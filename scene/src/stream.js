/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
import { PAN, drawFrame, createPlayer } from './film.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => { const x = clamp(t); return x * x * (3 - 2 * x); };
const part = (t, a, b) => clamp((t - a) / (b - a));

const CARD = { w: 4.5, h: .5, d: 2.95 };
const CELL = { w: 5.15, d: 3.45, lip: 1.25 };
const TOKEN = { w: 3, h: .34, d: 2.2 };
const BRICK = { w: 2.05, h: .6, d: 2.5 };
const MOST = 12;
const SHORT = 16, LONG = 22;
const MOVES = { stall: .1, pick: .06, turned: .38, pass: .44, hold: .92 };
const PRESSED = { ...MOVES, lift: .06, seen: .66, load: .03, ready: .28, land: .95 };
const TIMED = { ...MOVES, lift: .05, seen: .4, load: .04, ready: .52, land: .97 };
const PLACES = {
  wide: { net: [-14, 6.1], tray: [-2.55, 6.1], screen: [11.5, 6.1, 10.4, 7.2], rail: [-2.6], tape: [-2.6], duel: [[6.4], [-1.8]], per: [SHORT, LONG], room: 34.4, wells: 1, gate: .19, many: [.82, .5], cards: { E: [-8.2, -3.7], F: [3.1, -3.7], D: [-14, -.3], P: [11.5, -.3] }, gap: 3.35 },
  tall: { net: [-6.3, 14.2], tray: [0, 3.9], screen: [4.1, 14.2, 11.2, 7.2], rail: [-3.75, -9.15], tape: [-6.05], duel: [[11.6, 6.6], [-1.2, -6.2]], per: [SHORT / 2, LONG / 2], room: 19.8, wells: 1.06, gate: .27, many: [.84, .6], cards: { E: [-5.05, -8.1], F: [5.05, -8.1], D: [-6.6, -3.4], P: [6.6, -3.4] }, gap: 3.12 }
};

export function createStream(THREE, tools) {
  const { plate, solid, metal, paint, carve, shaded, decal, RoundedBoxGeometry, FLOOR } = tools;
  const group = new THREE.Group();
  group.visible = false;
  tools.group.add(group);
  let P = PLACES.wide;
  const state = { ops: [], at: 0, slots: 3, total: 10, net: [], known: 0, seen: 0, seconds: SHORT, ruler: 1, marks: 1, times: 1, spots: [], peek: -1, rows: [], duel: 0, morph: 0, cards: 0, pads: { E: 1, F: 1, D: 1, P: 1 }, ghost: 1, knock: 0, spin: 0, swift: false };
  const add = mesh => { shaded(mesh); group.add(mesh); return mesh; };
  const set = (mesh, u, h, v, size = 1) => { mesh.position.set(u, h, -v); mesh.scale.setScalar(size); mesh.visible = size > .01; };
  const wear = (mesh, material) => { if (mesh.material !== material) mesh.material = material; };
  const font = (size, weight = 600) => weight + ' ' + size + 'px "Backstage TC", sans-serif';
  const shapes = {};
  const shape = (w, d, h, r) => shapes[[w, d, h]] || (shapes[[w, d, h]] = plate(w, d, h, r));
  const made = {};
  const once = (key, make) => made[key] || (made[key] = make());

  const frames = Array.from({ length: MOST }, (_, i) => once('film' + (i + 1), () => paint(i < 3 ? 960 : 768, i < 3 ? 600 : 480, (x, w, h) => drawFrame(x, w, h, i + 1))));
  const film = n => frames[clamp(n, 1, MOST) - 1];
  const cardSkins = frames.map((frame, i) => {
    const material = metal(paint(512, 336, (x, w, h) => {
      x.fillStyle = '#f4f6f8'; x.fillRect(0, 0, w, h);
      x.drawImage(frame.image, frame.image.width * PAN / 2, 0, frame.image.width * (1 - PAN), frame.image.height, 20, 20, w - 40, h - 40);
      const wide = i > 8 ? 138 : 104;
      x.fillStyle = '#15181c'; x.beginPath(); x.roundRect(20, 20, wide, 112, [0, 0, 24, 0]); x.fill();
      x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = font(92); x.fillText(String(i + 1), 20 + wide / 2, 82);
    }));
    material.metalness = .05;
    material.roughness = .6;
    return material;
  });
  const slab = carve(new RoundedBoxGeometry(CARD.w, CARD.h, CARD.d, 3, .13));
  const cards = cardSkins.map(material => add(new THREE.Mesh(slab, material)));
  const ghostSkin = n => once('ghost' + n, () => {
    const material = metal(paint(512, 336, (x, w, h) => {
      x.drawImage(cardSkins[n - 1].map.image, 0, 0);
      x.globalCompositeOperation = 'saturation'; x.fillStyle = '#808080'; x.fillRect(0, 0, w, h);
      x.globalCompositeOperation = 'source-over'; x.fillStyle = 'rgba(186,192,198,.62)'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#5b636b'; x.lineWidth = 13; x.lineCap = 'round'; x.beginPath(); x.moveTo(150, 30); x.lineTo(w - 36, 118); x.moveTo(w - 36, 30); x.lineTo(150, 118); x.stroke();
    }));
    material.metalness = .02;
    material.roughness = .9;
    return material;
  });
  const ghost = add(new THREE.Mesh(slab, cardSkins[0]));

  const coverShapes = [.98, 1.27].map(wide => {
    const w = CARD.w - .34, d = CARD.d - .34, notch = [wide, 1.0], s = new THREE.Shape();
    s.moveTo(-w / 2, -d / 2); s.lineTo(w / 2, -d / 2); s.lineTo(w / 2, d / 2); s.lineTo(-w / 2 + notch[0], d / 2); s.lineTo(-w / 2 + notch[0], d / 2 - notch[1]); s.lineTo(-w / 2, d / 2 - notch[1]); s.closePath();
    return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
  });
  const coverMaterial = new THREE.MeshStandardMaterial({ color: '#b4c4d4', roughness: .8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const cut = { value: 0 };
  coverMaterial.onBeforeCompile = s => {
    s.uniforms.uCut = cut;
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vAcross;\nvoid main() {\nvAcross = position.x / ' + (CARD.w - .34).toFixed(2) + ' + 0.5;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vAcross;\nuniform float uCut;\nvoid main() {\nif (vAcross < uCut) discard;').replace('#include <color_fragment>', '#include <color_fragment>\nif (uCut > 0.004 && vAcross < uCut + 0.03) diffuseColor.rgb = vec3(0.02, 0.13, 0.36);');
  };
  coverMaterial.customProgramCacheKey = () => 'cover';
  const cover = new THREE.Mesh(coverShapes[0], coverMaterial);
  cover.receiveShadow = true;
  group.add(cover);
  const todo = decal(4.1, 2.5, paint(410, 250, (x, w, h) => {
    x.strokeStyle = x.fillStyle = '#24313d'; x.lineCap = x.lineJoin = 'round'; x.lineWidth = 13;
    x.translate(28, 0); x.beginPath(); x.moveTo(w / 2, 26); x.lineTo(w / 2, 92); x.moveTo(w / 2 - 30, 64); x.lineTo(w / 2, 94); x.lineTo(w / 2 + 30, 64); x.moveTo(w / 2 - 46, 124); x.lineTo(w / 2 + 46, 124); x.stroke(); x.translate(-28, 0);
    x.font = font(74); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('還沒下載', w / 2, 196);
  }), group);
  Object.assign(todo.material, { polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });

  const steel = solid({ color: '#3f4851', roughness: .45, metalness: .35, envMapIntensity: .7 });
  const blue = solid({ color: '#30567c', roughness: .55, metalness: .15, envMapIntensity: .55 });
  const deep = solid({ color: '#234361', roughness: .7, metalness: .1, envMapIntensity: .35 });
  const pale = solid({ color: '#d0d4d8', metalness: .3, roughness: .45, envMapIntensity: .55 });
  const black = solid({ color: '#15181c', roughness: .38, metalness: .4, envMapIntensity: .85 });
  const base = add(new THREE.Mesh(shape(5.8, 7.3, .4, .7), steel));
  const tray = add(new THREE.Mesh(shape(16.2, 5.6, .3, .6), blue));
  const wells = Array.from({ length: MOST }, () => add(new THREE.Mesh(shape(4.78, 3.2, .06, .3), deep)));
  const goal = decal(4.3, 2.75, paint(430, 275, (x, w, h) => {
    x.strokeStyle = 'rgba(255,255,255,.72)'; x.lineWidth = 7; x.lineCap = 'round'; x.setLineDash([22, 17]); x.beginPath(); x.roundRect(8, 8, w - 16, h - 16, 26); x.stroke();
    x.fillStyle = '#ffffff'; x.font = font(64); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('下一個放', w / 2, h / 2 + 4);
  }), group);
  const signal = [true, false].map(on => decal(4.3, 1.9, paint(430, 190, (x, w, h) => {
    x.strokeStyle = x.fillStyle = '#ffffff'; x.lineCap = x.lineJoin = 'round';
    x.lineWidth = 17; x.beginPath(); x.moveTo(104, 26); x.lineTo(104, 116); x.moveTo(66, 80); x.lineTo(104, 118); x.lineTo(142, 80); x.moveTo(48, 158); x.lineTo(160, 158); x.stroke();
    for (let i = 0; i < 3; i++) { x.globalAlpha = on ? 1 : .32; x.beginPath(); x.roundRect(252 + i * 46, 118 - i * 40, 28, 46 + i * 40, 8); x.fill(); }
    x.globalAlpha = 1;
    if (!on) { x.lineWidth = 16; x.beginPath(); x.moveTo(238, 26); x.lineTo(388, 170); x.stroke(); }
  }), group));

  const tv = new THREE.Group();
  group.add(tv);
  tv.rotation.x = .2;
  const foot = shaded(new THREE.Mesh(shape(5.4, 2.6, .24, .8), black));
  group.add(foot);
  const player = createPlayer(THREE, false);
  player.material.map = film(1);
  const bodies = {}, panes = {};
  for (const name in PLACES) {
    const [, , w, d] = PLACES[name].screen;
    bodies[name] = shaded(new THREE.Mesh(plate(w, d, .5, .5), black));
    bodies[name].position.set(0, 0, -d / 2);
    panes[name] = new THREE.Mesh(new THREE.PlaneGeometry(w - .7, d - .7), player.material);
    panes[name].rotation.x = -Math.PI / 2;
    panes[name].position.set(0, .575, -d / 2);
    tv.add(bodies[name], panes[name]);
  }

  const dashed = (x, w, h) => { x.strokeStyle = 'rgba(255,255,255,.62)'; x.lineWidth = 7; x.setLineDash([22, 16]); x.lineCap = 'round'; x.beginPath(); x.roundRect(8, 8, w - 16, h - 16, 30); x.stroke(); x.setLineDash([]); };
  const faces = [
    paint(420, 308, (x, w, h) => { x.fillStyle = '#f4f6f8'; x.beginPath(); x.roundRect(0, 0, w, h, 40); x.fill(); x.strokeStyle = '#59636d'; x.lineWidth = 9; x.setLineDash([26, 18]); x.beginPath(); x.roundRect(24, 24, w - 48, h - 48, 30); x.stroke(); x.fillStyle = '#15181c'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = font(132); x.fillText('空位', w / 2, h / 2 + 8); }),
    paint(420, 308, (x, w, h) => { x.fillStyle = '#255a8c'; x.beginPath(); x.roundRect(0, 0, w, h, 40); x.fill(); x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.beginPath(); x.moveTo(36, 106); x.lineTo(106, 154); x.lineTo(36, 202); x.closePath(); x.lineJoin = 'round'; x.lineWidth = 12; x.strokeStyle = '#ffffff'; x.stroke(); x.fill(); x.font = font(132); x.fillText('片段', w / 2 + 44, h / 2 + 8); })
  ];
  const tokenShape = carve(new RoundedBoxGeometry(TOKEN.w, TOKEN.h, TOKEN.d, 3, .12));
  const tokenBody = solid({ color: '#dfe4e8', roughness: .5, metalness: .1 });
  const tokens = [0, 1, 2].map(() => {
    const token = new THREE.Group();
    token.add(shaded(new THREE.Mesh(tokenShape, tokenBody)));
    const [front, back] = faces.map(map => decal(TOKEN.w - .12, TOKEN.d - .12, map, token));
    front.position.y = TOKEN.h / 2 + .012;
    back.position.y = -TOKEN.h / 2 - .012;
    back.rotation.x = Math.PI / 2;
    group.add(token);
    return token;
  });
  const pads = {};
  for (const name of ['E', 'F', 'D', 'P']) {
    const many = name === 'E' || name === 'F', w = TOKEN.w + .6, d = TOKEN.d + .6;
    pads[name] = { plate: add(new THREE.Mesh(shape(w, d, .1, .4), steel)), w: w, d: d, marks: (many ? [-1, 0, 1] : [0]).map(() => decal(TOKEN.w, TOKEN.d, once('dashed', () => paint(420, 308, dashed)), group)) };
  }
  const spinners = ['D', 'P'].map(() => decal(1.5, 1.5, once('spinner', () => paint(150, 150, x => { x.lineWidth = 19; x.lineCap = 'round'; x.strokeStyle = 'rgba(255,255,255,.28)'; x.beginPath(); x.arc(75, 75, 52, 0, 7); x.stroke(); x.strokeStyle = '#ffffff'; x.beginPath(); x.arc(75, 75, 52, -1.5, .5); x.stroke(); })), group));

  const brick = carve(new RoundedBoxGeometry(BRICK.w, BRICK.h, BRICK.d, 2, .1));
  const ring = (x, u, v, r, wide) => { x.lineWidth = wide; x.lineCap = 'round'; x.strokeStyle = 'rgba(255,255,255,.24)'; x.beginPath(); x.arc(u, v, r, 0, 7); x.stroke(); x.strokeStyle = '#ffffff'; x.beginPath(); x.arc(u, v, r, -1.5, .5); x.stroke(); };
  const brickSkin = look => once('brick' + look, () => {
    const material = metal(paint(320, 390, (x, w, h) => {
      x.fillStyle = look === 'wait' ? '#15181c' : look === 'save' || look === 'before' ? '#5d6771' : '#eef1f3'; x.fillRect(0, 0, w, h);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      if (look === 'wait') { ring(x, w / 2, 138, 70, 24); x.fillStyle = '#ffffff'; x.font = font(92); x.fillText('在等', w / 2, 308); }
      else if (look === 'save') { x.fillStyle = '#ffffff'; x.font = font(108); x.fillText('先等', w / 2, h / 2 + 6); }
      else if (look !== 'before') {
        const frame = film(look).image;
        x.drawImage(frame, frame.width * .2, frame.height * .1, frame.width * .62, frame.height * .62, 18, 224, w - 36, h - 242);
        x.fillStyle = '#15181c'; x.font = font(188); x.fillText(String(look), w / 2, 124);
      }
    }));
    material.metalness = .05;
    return material;
  });
  const bricks = Array.from({ length: LONG * 2 }, () => add(new THREE.Mesh(brick, brickSkin('save'))));
  const FLAT = .4, sash = n => once('sash' + n, () => paint(600, 130, (x, w, h) => { x.fillStyle = '#ffffff'; x.font = font(104); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('先等' + n + '秒', w / 2, h / 2 + 5); }));
  const sashMark = decal(6, 1.3, sash(1), group);
  const slats = [0, 1, 2, 3].map(() => add(new THREE.Mesh(shape(P.room + .6, 2.3, .12, .25), pale)));
  const numbers = Array.from({ length: LONG * 2 }, (_, i) => decal(1.5, .75, once('number' + i % LONG, () => paint(128, 64, (x, w, h) => { x.fillStyle = '#30383f'; x.font = font(56); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i % LONG + 1), w / 2, h / 2 + 3); })), group));
  const LINKS = { load: ['通', '#8fb1d1', '#15181c'], down: ['通', '#2d6da8', '#ffffff'], full: ['沒位子', '#ff7a1a', '#15181c'], cut: ['斷', '', '#15181c'], rest: ['', '#aeb6bd', ''], on: ['通', '#8fb1d1', '#15181c'], off: ['斷', '', '#6b747c'], blank: ['', '', ''] };
  const linkSkin = look => once('link' + look, () => paint(256, 128, (x, w, h) => {
    const [word, fill, ink] = LINKS[look];
    x.lineWidth = 9;
    x.beginPath(); x.roundRect(8, 8, w - 16, h - 16, 30);
    if (fill) {
      x.fillStyle = fill; x.fill();
      if (look === 'load') { x.save(); x.clip(); x.fillStyle = '#2d6da8'; x.fillRect(0, 0, w * .36, h); x.restore(); }
    } else { x.strokeStyle = look === 'blank' ? 'rgba(57,65,74,.28)' : ink; if (look !== 'cut') x.setLineDash([20, 15]); x.stroke(); }
    x.fillStyle = ink || '#000'; x.font = font(word.length > 1 ? 72 : 84); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(word, w / 2, h / 2 + 5);
  }));
  const links = Array.from({ length: LONG }, () => decal(1.8, .9, linkSkin('blank'), group));
  const pointerSkin = paint(200, 248, x => { x.strokeStyle = '#ff7a1a'; x.lineWidth = 13; x.beginPath(); x.roundRect(9, 9, 182, 230, 26); x.stroke(); });
  const pointers = [0, 1].map(() => decal(2.5, 3.1, pointerSkin, group));
  const peeker = decal(2.5, 3.1, paint(200, 248, x => { x.strokeStyle = '#15181c'; x.lineWidth = 9; x.beginPath(); x.roundRect(9, 9, 182, 230, 26); x.stroke(); }), group);

  function grid() {
    const n = state.slots, [cols, size] = n > 6 ? [6, P.many[1]] : n > 3 ? [3, P.many[0]] : [n, P.wells];
    const rows = Math.ceil(n / cols), lip = n > 3 ? .16 : CELL.lip;
    return { cols: cols, rows: rows, size: size, w: (cols * CELL.w + .75) * size, d: (rows * CELL.d + 2 * lip) * size + .45 };
  }
  function seat(i) {
    const g = grid();
    return { u: P.tray[0] + (i % g.cols - (g.cols - 1) / 2) * CELL.w * g.size, h: FLOOR + .42 + CARD.h / 2 * g.size, v: P.tray[1] + ((g.rows - 1) / 2 - Math.floor(i / g.cols)) * CELL.d * g.size, size: g.size };
  }
  const home = () => ({ u: P.net[0], h: FLOOR + .43 + CARD.h / 2, v: P.net[1] - 1.35, size: 1.12 });
  function door(i) { const a = home(), b = seat(i), e = P.gate; return { u: lerp(a.u, b.u, e), h: FLOOR + 1.15, v: lerp(a.v, b.v, e), size: 1.12 }; }
  const inside = () => ({ u: P.screen[0], h: FLOOR + 1.5, v: P.screen[1] - .4, size: 1.5 });
  const lift = part => Math.sin(Math.PI * part);
  function fly(mesh, from, to, e, high, sizeTo = to.size) {
    set(mesh, lerp(from.u, to.u, e), lerp(from.h, to.h, e) + lift(e) * high, lerp(from.v, to.v, e), lerp(from.size, sizeTo, e));
  }
  const span = () => ease((state.seconds - SHORT) / (LONG - SHORT));
  const longRows = () => state.rows.some(row => row.steps.length > SHORT);
  const rail = () => (state.net.length ? P.rail : P.tape);
  const taped = () => P.per[0] * P.tape.length;
  function cell(i, spots = rail()) {
    const at = which => { const per = P.per[which], gap = P.room / per, row = Math.min(Math.floor(i / per), spots.length - 1); return { u: (i - row * per - (per - 1) / 2) * gap, v: spots[row], gap: gap }; };
    const k = spots === rail() ? span() : longRows() ? 1 : 0;
    if (k <= 0) return at(0);
    if (k >= 1) return at(1);
    const a = at(0), b = at(1);
    return { u: lerp(a.u, b.u, k), v: lerp(a.v, b.v, k), gap: lerp(a.gap, b.gap, k) };
  }
  const brickSize = gap => Math.min(1, gap / 2.18);
  const lookOf = step => (step.play === null ? 'save' : step.play);

  const marks = { put: { u: 0, h: 0, v: 0 }, take: { u: 0, h: 0, v: 0 } };
  const faceOf = where => (where[0] === 'F' || where[0] === 'P' ? 1 : 0);
  function place(where) {
    const [u, v] = P.cards[where[0]];
    return { u: u + (where.length > 1 ? (Number(where.slice(1)) - 1) * P.gap : 0), v: v };
  }

  const beat = () => (state.net.length ? TIMED : PRESSED);
  function now() {
    const BEAT = beat(), total = state.ops.length;
    const at = clamp(state.at, 0, total), k = Math.min(Math.floor(at + 1e-6), total), t = at - k < 1e-5 ? 0 : at - k;
    const step = t > 0 ? state.ops[k] : null, last = k > 0 ? state.ops[k - 1] : null, any = step || last;
    const plays = Boolean(step) && Number.isInteger(step.play), seen = plays && t >= BEAT.seen, landed = Boolean(step && step.got) && t >= lerp(BEAT.ready, BEAT.land, .86);
    const dry = one => one.play === 'wait' || one.playing === 'wait';
    let stuck = false;
    for (let i = k - 1; i >= 0; i--) { if (dry(state.ops[i])) { stuck = true; break; } if (state.ops[i].play !== null) break; }
    const was = stuck;
    if (step && dry(step) && t >= BEAT.stall) stuck = true;
    if (seen) stuck = false;
    const hand = { d: null, p: null }, pile = { E: 0, F: 0 }, before = any && any.cards ? (step ? step.cardsHad : last.cards) : tokens.map((_, i) => 'E' + i);
    const go = before.map((from, i) => { const to = step && step.cards ? step.cards[i] : from; return from === to ? null : { card: i, from: from, to: to, gives: from.length === 1 }; }).filter(Boolean)[0] || null;
    before.forEach((from, i) => {
      const moves = go && go.card === i, spot = !moves || t < (go.gives ? BEAT.pass : BEAT.pick) + .07 ? from : t >= BEAT.hold - .04 ? go.to : null;
      if (spot === null) return;
      if (spot === 'D') hand.d = i; else if (spot === 'P') hand.p = i; else pile[spot[0]]++;
    });
    const waits = { d: false, p: false };
    for (const who of ['d', 'p']) {
      const had = Boolean(last && last.waits && last.waits[who]), has = Boolean(any && any.waits && any.waits[who]);
      waits[who] = step ? (has ? had || t >= BEAT.stall : had && hand[who] === null) : has;
    }
    return {
      k: k, t: t, step: step, last: last, was: was, stuck: stuck,
      count: (last ? last.count : 0) - (plays && t >= lerp(BEAT.lift, BEAT.seen, .15) ? 1 : 0) + (landed && step.over === null ? 1 : 0),
      shown: seen ? step.play : (last && last.shown) || null,
      next: landed ? step.next : step ? step.got || step.next : last ? last.next : 1,
      cut: Boolean(any && any.link === 'cut'),
      blocked: Boolean(any) && (any.link === 'full' || Boolean(any.waits ? waits.d : any.blocked && any.link !== 'down')),
      hand: hand, pile: pile, go: go, waits: waits,
      woken: step && step.wake && t >= BEAT.hold - .04 ? step.wake : !step && last && last.wake ? last.wake : null
    };
  }

  function refresh() {
    const BEAT = beat(), duel = ease(state.duel), rest = 1 - duel;
    const total = state.ops.length, facts = now(), { k, t, step, last } = facts;
    const held = last ? last.tray : [];

    set(base, P.net[0], FLOOR, P.net[1], rest);
    const board = grid();
    tray.geometry = shape(board.w, board.d, .3, .6);
    set(tray, P.tray[0], FLOOR, P.tray[1], rest);
    wells.forEach((mesh, i) => { const s = seat(i); set(mesh, s.u, FLOOR + .33, s.v, i < state.slots ? s.size * rest : 0); });
    const write = last ? (last.to === null ? last.write : (last.write + 1) % state.slots) : 0;
    goal.visible = rest > .5 && state.marks > .5 && !state.brief && state.cards < .5 && state.slots <= 3 && (step ? step.got || step.next : last ? last.next : total ? 1 : null) !== null && !held[write];
    if (goal.visible) { const s = seat(write); goal.position.set(s.u, FLOOR + .49, -s.v); goal.scale.setScalar(s.size); }
    tv.visible = foot.visible = rest > .01;
    tv.position.set(P.screen[0], FLOOR + .1, -P.screen[1] + P.screen[3] / 2);
    tv.scale.setScalar(Math.max(.01, rest));
    set(foot, P.screen[0], FLOOR, P.screen[1] + 2, rest);
    for (const name in PLACES) bodies[name].visible = panes[name].visible = PLACES[name] === P;

    cards.forEach(mesh => { mesh.visible = false; });
    for (let i = 0; i < state.slots; i++) {
      const n = held[i];
      if (!n || (step && step.from === i)) continue;
      const s = seat(i);
      set(cards[n - 1], s.u, s.h, s.v, s.size * rest);
      if (step && step.over === n && t >= .92) cards[n - 1].visible = false;
    }
    if (step && step.from !== null) {
      const e = ease(part(t, BEAT.lift, BEAT.seen)), n = step.play;
      if (e < 1 && state.swift) { const s = seat(step.from); set(cards[n - 1], s.u, s.h, s.v, s.size * (1 - e)); }
      else if (e < 1) fly(cards[n - 1], seat(step.from), inside(), e, 1.6, 1.1);
      cards[n - 1].scale.multiplyScalar(rest * (1 - ease(part(e, .72, 1)) * .96));
    }
    const covered = step ? step.over || null : last ? last.over || null : null, slid = step ? ease(part(t, .92, 1)) : 1;
    ghost.visible = Boolean(covered) && rest > .5 && state.ghost > .01 && (!step || t >= .92);
    if (ghost.visible) {
      const s = seat((step || last).to), size = s.size * state.ghost;
      wear(ghost, ghostSkin(covered));
      ghost.position.set(s.u - .3 * slid, s.h - CARD.h * .42, -(s.v + 1.2 * slid * s.size));
      ghost.scale.set(size, .16 * size, size);
    }
    const next = step ? (step.got || step.next) : last ? last.next : total || state.total ? 1 : null;
    cover.visible = todo.visible = false;
    if (next && rest > .01) {
      const mesh = cards[next - 1], out = door(write), hands = !state.net.length && state.cards < .5, stuck = Boolean(last && last.blocked) && hands;
      const share = step ? step.part || (step.got ? [0, 1] : [0, 0]) : last && last.part && last.link !== 'down' ? [last.part[1], last.part[1]] : [0, 0];
      let from = home(), spot = from, e = 0, gate = 0, loaded = share[1] - share[0] === 1 ? part(t, BEAT.load, BEAT.ready) : share[1] < 1 ? lerp(share[0], share[1], t) : lerp(share[0], share[1], part(t, 0, BEAT.ready));
      if (step && step.got) { e = ease(part(t, BEAT.ready + .02, BEAT.land)); spot = seat(step.to); }
      if (hands) {
        if (stuck || (step && step.link === 'full')) { gate = stuck ? 1 : ease(part(t, .42, .72)); loaded = stuck ? 1 : part(t, .05, .38); }
        else if (state.knock > 0 && !(last && last.over)) { gate = state.knock; loaded = 1; }
        if (step && step.got && gate > 0) { from = out; e = ease(part(t, .16, BEAT.land)); gate = 0; loaded = 1; }
      } else if (step && step.link === 'full') gate = last && last.link === 'full' ? 1 : ease(part(t, .1, .42));
      else if (last && last.link === 'full') gate = step ? 1 - ease(part(t, 0, .16)) : 1;
      const swift = state.swift && step && step.got && gate === 0;
      if (swift) { const at = e < .5 ? from : spot; set(mesh, at.u, at.h, at.v, at.size * Math.abs(1 - 2 * e)); }
      else fly(mesh, from, gate > 0 ? out : spot, gate > 0 ? gate : e, gate > 0 ? .5 : step && step.over ? 2.2 : 2);
      if (step && step.over && e > .5) mesh.position.y = Math.max(mesh.position.y, FLOOR + .42 + CARD.h * seat(step.to).size * (1.5 - part(t, .9, 1)));
      if (step && step.link === 'full' && !stuck) mesh.position.x -= lift(part(t, .72, .88)) * .3;
      mesh.scale.multiplyScalar(rest);
      const calm = one => !one || (one.link !== 'down' && one.link !== 'load'), kept = !state.net.length || calm(last);
      const still = !step ? 1 : share[1] > share[0] ? (kept ? 1 - ease(part(t, 0, BEAT.load + .03)) : 0) : kept ? 1 : ease(part(t, .02, .2));
      const hide = (n, mesh, loaded, told) => { todo.visible = mesh.visible && loaded < .004 && told > .02; todo.material.opacity = told; todo.position.set(mesh.position.x, mesh.position.y + CARD.h / 2 * mesh.scale.y + .03, mesh.position.z); todo.scale.copy(mesh.scale); cover.visible = mesh.visible; cover.geometry = coverShapes[n > 9 ? 1 : 0]; cut.value = loaded; cover.position.set(mesh.position.x, mesh.position.y + CARD.h / 2 * mesh.scale.y + .012, mesh.position.z); cover.scale.copy(mesh.scale); };
      if (loaded < 1) hide(next, mesh, loaded, still);
      else if (step && step.got && step.next && e > 0) { const { u, h, v, size } = home(), born = ease(part(t, .84, 1)); if (born > .01) { set(cards[step.next - 1], u, h, v, size * born * rest); hide(step.next, cards[step.next - 1], 0, state.net.length ? 0 : born); } }
    }
    signal.forEach((mesh, i) => { mesh.visible = rest > .5 && facts.cut === Boolean(i); mesh.position.set(P.net[0], FLOOR + .475, -P.net[1] - 2.15); });

    const waiting = facts.stuck ? (facts.was ? 1 : part(t, BEAT.stall, BEAT.stall + .12)) : 0;
    const done = facts.shown || 0, going = step && Number.isInteger(step.play) ? part(t, BEAT.seen, 1) : 1;
    const map = film(done || 1);
    if (player.material.map !== map) player.material.map = map;
    const store = facts.count;
    player.set({ Pan: done ? (step && step.play !== done ? 1 : going) : 0, Veil: waiting ? .82 * waiting : done ? 0 : .5, Spin: facts.stuck ? state.spin % 6.2832 : -1, Done: done ? (done - 1 + (step && step.play !== done ? 1 : going)) / state.total : 0, Load: done ? Math.min(1, (done + store) / state.total) : store / state.total, Icon: done ? 1 : 0, Total: state.total });

    const from = last ? { read: (last.from === null ? last.read : (last.read + 1) % state.slots), write: last.to === null ? last.write : (last.write + 1) % state.slots } : { read: 0, write: 0 };
    for (const [name, spot, moves, e] of [['put', from.write, step && step.to !== null, ease(part(t, .8, 1))], ['take', from.read, step && step.from !== null, ease(part(t, BEAT.lift, BEAT.seen))]]) {
      const one = seat(spot), two = seat(moves ? (spot + 1) % state.slots : spot), edge = (name === 'put' ? CARD.d / 2 + .16 : -CARD.d / 2 - .3) * one.size;
      Object.assign(marks[name], { u: lerp(one.u, two.u, e), h: FLOOR + (name === 'put' ? .5 : .3), v: lerp(one.v, two.v, e) + edge });
    }

    const dealt = ease(state.cards) * rest;
    for (const name in pads) {
      const [u, v] = P.cards[name], pad = pads[name], deal = dealt * ease(state.pads[name]);
      if (pad.marks.length > 1) { pad.w = P.gap * 3 + .3; pad.plate.geometry = shape(pad.w, pad.d, .1, .4); }
      set(pad.plate, u, FLOOR, v, deal);
      pad.marks.forEach((mesh, i) => { mesh.visible = deal > .02; mesh.position.set(u + (pad.marks.length > 1 ? (i - 1) * P.gap : 0) * deal, FLOOR + .175, -v); mesh.scale.setScalar(Math.max(.01, deal)); });
    }
    tokens.forEach((token, i) => {
      token.visible = dealt > .02;
      if (!token.visible) return;
      const a = step && step.cardsHad ? step.cardsHad[i] : last && last.cards ? last.cards[i] : 'E' + i, b = step && step.cards ? step.cards[i] : a;
      const one = place(a), two = place(b), turns = faceOf(a) !== faceOf(b), flip = turns ? part(t, .04, BEAT.turned) : 0;
      const e = a === b ? 0 : ease(part(t, turns ? BEAT.pass : BEAT.pick, BEAT.hold)), far = Math.hypot(one.u - two.u, one.v - two.v);
      set(token, lerp(one.u, two.u, e), FLOOR + .19 + TOKEN.h / 2 + Math.sin(Math.PI * ease(flip)) * TOKEN.d * .52 + lift(e) * Math.min(1.5, .7 + far * .05), lerp(one.v, two.v, e), dealt);
      token.rotation.x = Math.PI * (faceOf(a) + ease(flip));
    });
    spinners.forEach((mesh, i) => {
      const name = i ? 'P' : 'D', on = dealt > .5 && facts.waits[i ? 'p' : 'd'];
      mesh.visible = Boolean(on);
      if (!on) return;
      mesh.position.set(P.cards[name][0], FLOOR + .2, -P.cards[name][1]);
      mesh.rotation.z = -state.spin % 6.2832;
    });

    const ruler = ease(state.ruler) * rest, cells = Math.round(state.seconds) > SHORT ? LONG : SHORT;
    const tape = state.net.length ? [] : state.ops.map((item, i) => (item.play === null || item.play === 'end' ? -1 : i)).filter(i => i >= 0).slice(-Math.min(cells, taped()));
    const spots = duel > .5 ? P.duel.flat() : rail();
    slats.forEach((mesh, i) => {
      const wide = duel <= .5 && state.net.length > 0;
      mesh.geometry = shape(P.room + .6, wide ? 2.3 : 1.1, .12, .25);
      set(mesh, 0, FLOOR, (spots[i] || 0) - 1.36 - (wide ? 1.15 : .55), i < spots.length && (state.net.length || duel > .5 || i === 0 || tape.length > P.per[0] * i) ? (duel > .5 ? duel : ruler) : 0);
    });
    const seen = Math.max(state.seen, step ? k + 1 : k);
    const told = ruler * ease(state.times);
    links.forEach((mesh, i) => {
      const on = told > .02 && i < cells && state.net.length > 0;
      mesh.visible = on;
      if (!on) return;
      const c = cell(i), done = state.ops[i], bit = state.net[i % state.net.length];
      const look = i < seen && done && (i < k || i < state.seen || t > BEAT.stall) ? done.link : i < state.known ? (bit ? 'on' : 'off') : 'blank';
      const map = linkSkin(look);
      if (mesh.material.map !== map) mesh.material.map = map;
      const big = P === PLACES.tall ? 1.2 : 1;
      mesh.position.set(c.u, FLOOR + .2, -c.v + 3);
      mesh.scale.set(Math.min(1.3, c.gap / 2.15 * big) * told, big * told, told);
    });
    numbers.forEach((mesh, i) => {
      const row = Math.floor(i / LONG), second = i % LONG;
      const many = duel > .5, on = many ? row < state.rows.length && second < (longRows() ? LONG : SHORT) : row === 0 && second < cells && told > .02 && state.net.length > 0;
      mesh.visible = on;
      if (!on) return;
      const c = cell(second, many ? P.duel[row] : rail());
      mesh.position.set(c.u, FLOOR + .2, -c.v + 1.94);
      mesh.scale.setScalar(many ? duel : told);
    });
    let ahead = 0, tip = 0;
    bricks.forEach((mesh, index) => {
      mesh.visible = false;
      const row = Math.floor(index / LONG), i = index % LONG;
      if (duel > .5) {
        const line = state.rows[row], other = state.rows[0];
        if (!line || i >= line.steps.length || i >= line.at) return;
        const look = lookOf(line.steps[i]), c = cell(i, P.duel[row]), scale = brickSize(c.gap);
        let u = c.u, v = c.v, h = FLOOR + BRICK.h / 2 * scale + .02, kind = look;
        if (row === 1 && state.morph < 1) {
          const old = line.from[i], a = cell(old, P.duel[0]), e = ease(part(state.morph * 1.5 - .5 * i / line.steps.length, 0, 1));
          if (state.morph <= 0) return;
          u = lerp(a.u, c.u, e); v = lerp(a.v, c.v, e); h += lift(e) * 2.4;
          if (e < .6) kind = lookOf(other.steps[old]);
        }
        wear(mesh, brickSkin(kind));
        set(mesh, u, h, v, scale * duel);
        return;
      }
      const order = state.net.length ? null : tape, j = order ? order[i] : i;
      if (row || i >= cells || j === undefined || j >= state.ops.length || ruler < .02) return;
      if (!order && state.ops[j].play === 'save') {
        const long = j < k || i < state.seen ? 1 : j === k && step ? ease(part(t, .06, .6)) : 0, c = cell(i), scale = brickSize(c.gap);
        if (long < .02) return;
        wear(mesh, brickSkin('before'));
        set(mesh, c.u - c.gap / 2 * (1 - long), FLOOR + BRICK.h * FLAT / 2 * scale + .02, c.v, scale * ruler);
        mesh.scale.set(c.gap / BRICK.w * long * ruler, FLAT * scale * ruler, scale * ruler);
        ahead = i + 1;
        if (Math.abs(c.v - cell(0).v) < .01) tip = c.u - c.gap / 2 + c.gap * long;
        return;
      }
      const born = j < k || i < state.seen ? 1 : j === k && step ? ease(part(t, .3, .55)) : 0;
      if (!born) return;
      const c = cell(i), scale = brickSize(c.gap);
      wear(mesh, brickSkin(lookOf(state.ops[j])));
      set(mesh, c.u, FLOOR + BRICK.h / 2 * scale + .02 + (1 - born) * 1.8, c.v, scale * ruler * (born < 1 ? lerp(.7, 1, born) : 1));
    });
    sashMark.visible = ahead > 0;
    if (ahead) {
      const c = cell(0), from = c.u - c.gap / 2, scale = brickSize(c.gap), map = sash(ahead);
      sashMark.userData.seconds = ahead;
      if (sashMark.material.map !== map) sashMark.material.map = map;
      sashMark.position.set((from + tip) / 2, FLOOR + BRICK.h * FLAT * scale + .05, -c.v);
      sashMark.scale.setScalar(Math.min(1.15, (tip - from) * .9 / (3.2 + .6 * String(ahead).length)) * ruler);
    }
    pointers.forEach((mesh, i) => {
      const at = state.spots[i];
      mesh.visible = at !== undefined && ruler > .5;
      if (!mesh.visible) return;
      const c = cell(at), scale = brickSize(c.gap);
      mesh.position.set(c.u, FLOOR + BRICK.h * scale + .06, -c.v);
      mesh.scale.setScalar(scale);
    });
    peeker.visible = state.peek >= 0 && ruler > .5 && !state.spots.includes(state.peek);
    if (peeker.visible) { const c = cell(state.peek), scale = brickSize(c.gap); peeker.position.set(c.u, FLOOR + BRICK.h * scale + .05, -c.v); peeker.scale.setScalar(scale); }
  }

  function tick(dt, jump) {
    const facts = state.duel < .5 ? now() : null, wait = facts && (facts.stuck || (state.cards > .5 && (facts.waits.d || facts.waits.p)));
    if (!wait || jump || dt <= 0) return false;
    state.spin += dt * 4.6;
    return true;
  }

  function anchor(name) {
    if (name === 'net') return { u: P.net[0], h: FLOOR + 1, v: P.net[1] + 3.65 };
    if (name === 'tray') return { u: P.tray[0], h: FLOOR + .2, v: P.tray[1] - grid().d / 2 - (P === PLACES.tall && state.marks > .5 && state.slots <= 3 ? .75 : .2) };
    if (name === 'under') return { u: P.tray[0] + 5.2, h: FLOOR + .2, v: P.tray[1] - grid().d / 2 - 1.7 };
    if (name.startsWith('old')) { const s = seat(Number(name.slice(3))); return { u: s.u, h: FLOOR + .8, v: s.v + CARD.d / 2 * s.size + 1.25 }; }
    if (name === 'out') return { u: P.screen[0], h: FLOOR + .2, v: P.screen[1] - P.screen[3] / 2 - .25 };
    if (marks[name]) return marks[name];
    if (/^pad[EFDP]$/.test(name)) { const [u, v] = P.cards[name[3]]; return { u: u, h: FLOOR + .3, v: v + TOKEN.d / 2 + 1.1 }; }
    if (/^flank[EFDP]$/.test(name)) { const [u, v] = P.cards[name[5]]; return { u: u + ('ED'.includes(name[5]) ? -1 : 1) * (pads[name[5]].w / 2 + .35), h: FLOOR + .2, v: v }; }
    if (/^low[EFDP]$/.test(name)) { const [u, v] = P.cards[name[3]]; return { u: u, h: FLOOR + .1, v: v - TOKEN.d / 2 - .45 }; }
    if (name === 'ruler') { const c = cell(0); return { u: c.u - c.gap / 2, h: FLOOR + .9, v: c.v + BRICK.d / 2 + .35 }; }
    if (name === 'screen') return { u: P.screen[0], h: FLOOR + 2.3, v: P.screen[1] + P.screen[3] / 2 - .1 };
    if (name.startsWith('slot')) { const s = seat(Number(name.slice(4))); return { u: s.u, h: FLOOR + 1, v: s.v + CARD.d / 2 * s.size }; }
    if (name.startsWith('sec')) { const c = cell(Number(name.slice(3))); return { u: c.u, h: FLOOR + .9, v: c.v + BRICK.d / 2 }; }
    if (name.startsWith('tape')) { const i = Math.min(Number(name.slice(4)), taped()), c = cell(i); return { u: c.u + (i ? .05 : -.5) * c.gap, h: FLOOR + .2, v: c.v + (P === PLACES.tall ? -.9 : .5) }; }
    if (name === 'late') { const c = cell(Math.max(0, Math.min(taped(), state.ops.filter(item => item.play !== null && item.play !== 'end').length) - 2)); return { u: c.u, h: FLOOR + .9, v: c.v + BRICK.d / 2 }; }
    if (name.startsWith('link')) { const c = cell(Number(name.slice(4))); return { u: c.u, h: FLOOR, v: c.v - 3.5 }; }
    if (name.startsWith('row')) { const c = cell(0, P.duel[Number(name[3])]); return { u: c.u - c.gap / 2, h: FLOOR + .9, v: c.v + BRICK.d / 2 }; }
    if (name.startsWith('tail')) { const [row, i] = name.slice(4).split(',').map(Number), c = cell(i, P.duel[row]); return { u: c.u + c.gap * .95, h: FLOOR + .4, v: c.v }; }
    if (name.startsWith('end')) { const [row, i] = name.slice(3).split(',').map(Number), c = cell(i, P.duel[row]); return { u: c.u, h: FLOOR + .9, v: c.v + BRICK.d / 2 }; }
    return { u: 0, h: 0, v: 0 };
  }
  function hit(caster, world) {
    const over = (u, v, half, long) => caster.ray.intersectsBox(new THREE.Box3().setFromPoints([world(u - half, 0, v - long), world(u + half, 1.6, v + long)]));
    if (state.duel > .5) return null;
    if (state.cards > .5) for (const name in pads) if (over(P.cards[name][0], P.cards[name][1], pads[name].w / 2, pads[name].d / 2)) return 'pad' + name;
    if (over(P.tray[0], P.tray[1], grid().w / 2, grid().d / 2)) return 'tray';
    if (over(P.net[0], P.net[1], 2.9, 3.6)) return 'net';
    if (over(P.screen[0], P.screen[1], P.screen[2] / 2, P.screen[3] / 2)) return 'screen';
    if (state.ruler > .5 && state.net.length) for (let i = 0; i < Math.min(state.ops.length, LONG); i++) { const c = cell(i); if (over(c.u, c.v - .9, c.gap / 2, 2.4)) return 'sec' + i; }
    return null;
  }
  function outline(name) {
    const box = (u, v, w, d, h) => [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, z]) => tools.world(u + x * w / 2, h, v + z * d / 2));
    if (name === 'net') return box(P.net[0], P.net[1], 5.8, 7.3, FLOOR + .4);
    if (name === 'home') return box(P.net[0], P.net[1] - 1.35, CARD.w * 1.12 + .4, CARD.d * 1.12 + .4, FLOOR + .9);
    if (name === 'tray') return box(P.tray[0], P.tray[1], grid().w, grid().d, FLOOR + .3);
    if (name === 'screen') { tv.updateWorldMatrix(true, false); const w = P.screen[2] / 2, d = P.screen[3]; return [[-w, -d], [w, -d], [w, 0], [-w, 0]].map(([x, z]) => tv.localToWorld(new THREE.Vector3(x, .5, z))); }
    if (name.startsWith('brick')) { const [row, i] = name.slice(5).split(',').map(Number), c = cell(i, P.duel[row]), k = brickSize(c.gap); return box(c.u, c.v, BRICK.w * k + .12, BRICK.d * k + .12, FLOOR + BRICK.h * k); }
    if (name.startsWith('pad')) { const pad = pads[name[3]], [u, v] = P.cards[name[3]]; return box(u, v, pad.w, pad.d, FLOOR + .3); }
    if (name.startsWith('slot')) { const s = seat(Number(name.slice(4))); return box(s.u, s.v, CARD.w * s.size + .5, CARD.d * s.size + .5, FLOOR + .45); }
    return [];
  }
  function prepare() {
    ghostSkin(1);
    for (const look of ['save', 'before', 'wait', ...Array.from({ length: MOST }, (_, i) => i + 1)]) brickSkin(look);
    return [...cardSkins, ...faces.map(map => ({ map: map })), ...Object.values(made).map(item => (item.isTexture ? { map: item } : item)), ...Object.keys(LINKS).map(look => ({ map: linkSkin(look) }))];
  }
  function setLayout(name) { P = PLACES[name]; }
  const vital = [...cards, ...bricks, ...tokens];
  return { art: n => cardSkins[n - 1].map.image, player, group, state, now, beats: [PRESSED, TIMED], refresh, tick, anchor, hit, prepare, setLayout, vital, outline, film, bodies };
}
