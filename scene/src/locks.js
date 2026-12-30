/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
import { makeKey } from './key.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => { const x = clamp(t); return x * x * (3 - 2 * x); };

const INK = { A: '#2c69a6', B: '#1f7a5a' };
const SIDE = ['左', '右'];
const ALBUM = { w: 8.4, d: 6.4 };
const HAND = { w: 6.4, d: 6 };
const OP = { w: 2.9, h: .74, d: 2.3, gap: 3.1 };
const KEY = { size: .74, u: .5, row: 1.45, back: -2.1 };
const SHOT = { size: .6, u: 2.05, v: 1.25 };
const PLACES = {
  wide: { album: [[-12.9, 4.3], [12.9, 4.3]], hand: { A: [-4.4, 4.3], B: [4.4, 4.3] }, home: { A: [-9.1, -1.7], B: [9.1, -1.7] }, track: [0, -7.1] },
  tall: { album: [[-4.6, 11], [4.6, 11]], hand: { A: [-4.6, 2.2], B: [4.6, 2.2] }, home: { A: [-5.1, -3.4], B: [5.1, -3.4] }, track: [0, -10] }
};

export function createLocks(THREE, tools) {
  const { plate, solid, metal, paint, carve, shaded, decal, makePhoto, RoundedBoxGeometry, FLOOR } = tools;
  const group = new THREE.Group();
  group.visible = false;
  tools.group.add(group);
  let P = PLACES.wide;
  const start = { keys: [null, null, null, null], photo: { A: 0, B: 1 } };
  const state = { ops: [], frames: [start], at: 0, waits: [], plan: { A: [0, 1], B: [1, 0] }, shown: 1, spare: 0, lift: { A: 0, B: 0 }, want: { A: 0, B: 0 }, shake: { A: 0, B: 0 }, pull: { A: 0, B: 0 }, tug: 0 };

  const add = mesh => { shaded(mesh); group.add(mesh); return mesh; };
  const set = (mesh, u, h, v, size = 1) => { mesh.position.set(u, h, -v); mesh.scale.setScalar(size); mesh.visible = size > .01; };

  const outline = (x, cx, cy, k) => {
    x.save();
    x.translate(cx, cy);
    x.scale(k, k);
    x.lineWidth = .1;
    x.setLineDash([.22, .16]);
    x.beginPath(); x.arc(-1.5, 0, 1.12, 0, 7); x.stroke();
    x.beginPath(); x.roundRect(-.36, -.26, 3.42, .52, .24); x.stroke();
    x.beginPath(); x.rect(2.2, .26, .44, .84); x.stroke();
    x.beginPath(); x.rect(1.46, .26, .44, .58); x.stroke();
    x.restore();
  };
  const sign = (x, text, cx, cy, size) => { x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 ' + size + 'px "Backstage TC", sans-serif'; x.fillText(text, cx, cy); };
  const albumShape = plate(ALBUM.w, ALBUM.d, .3, .6);
  const albums = SIDE.map(side => add(new THREE.Mesh(albumShape, solid({ roughness: .5, metalness: .25, envMapIntensity: .6, map: paint(840, 640, (x, w, h) => {
    x.fillStyle = '#3a424b'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#8b96a1'; x.fillStyle = '#c9d0d8';
    outline(x, w / 2 + KEY.u * 100, h / 2 - KEY.back * 100, KEY.size * 100);
    sign(x, side, w / 2 - 315, h / 2 - KEY.back * 100 + 4, 92);
  }) }))));
  const rims = SIDE.map(() => decal(ALBUM.w + 1.1, ALBUM.d + 1.1, paint(380, 300, (x, w, h) => { x.strokeStyle = '#ffffff'; x.lineWidth = 11; x.beginPath(); x.roundRect(12, 12, w - 24, h - 24, 36); x.stroke(); }), group));
  const handShape = plate(HAND.w, HAND.d, .22, .6);
  const hands = {};
  for (const who of ['A', 'B']) hands[who] = add(new THREE.Mesh(handShape, solid({ roughness: .6, metalness: .1, envMapIntensity: .5, map: paint(640, 600, (x, w, h) => {
    x.fillStyle = INK[who]; x.fillRect(0, 0, w, h);
    x.strokeStyle = x.fillStyle = 'rgba(255,255,255,.62)';
    SIDE.forEach((side, i) => { const y = h / 2 - (i ? -1 : 1) * KEY.row * 100; outline(x, w / 2 + KEY.u * 100, y, KEY.size * 100); sign(x, side, w / 2 - 258, y + 3, 78); });
  }) })));

  const photos = { A: makePhoto('grey', 'blue', false), B: makePhoto('grey', 'green', false) };
  for (const who of ['A', 'B']) { photos[who].userData.reach(1); group.add(photos[who]); }
  const keys = [0, 1, 0, 1].map(lock => { const key = makeKey(THREE, tools, lock ? '#aeb6be' : '#c79a3e'); group.add(key); return key; });

  const brick = carve(new RoundedBoxGeometry(OP.w, OP.h, OP.d, 2, .1));
  const icon = (x, lock, cx, cy) => {
    x.lineWidth = 13; x.lineJoin = x.lineCap = 'round';
    if (lock === 2) { x.strokeRect(cx - 62, cy - 42, 124, 84); x.beginPath(); x.moveTo(cx - 48, cy + 30); x.lineTo(cx - 14, cy - 12); x.lineTo(cx + 12, cy + 16); x.lineTo(cx + 26, cy); x.lineTo(cx + 48, cy + 30); x.stroke(); return; }
    x.beginPath(); x.arc(cx - 42, cy, 28, 0, 7); x.stroke();
    x.beginPath(); x.moveTo(cx - 14, cy); x.lineTo(cx + 70, cy); x.moveTo(cx + 40, cy); x.lineTo(cx + 40, cy + 26); x.moveTo(cx + 66, cy); x.lineTo(cx + 66, cy + 32); x.stroke();
  };
  const bricks = {};
  for (const who of ['A', 'B']) bricks[who] = ['拿左邊', '拿右邊', '搬照片'].map((text, lock) => add(new THREE.Mesh(brick, metal(paint(400, 316, (x, w, h) => {
    x.fillStyle = INK[who]; x.fillRect(0, 0, w, h);
    x.fillStyle = x.strokeStyle = '#ffffff';
    icon(x, lock, w / 2, h * .32);
    x.textAlign = 'center'; x.font = '600 92px "Backstage TC", sans-serif'; x.fillText(text, w / 2, h * .87);
  })))));
  const trackLength = OP.gap * 6 + 1.4;
  const track = add(new THREE.Mesh(plate(trackLength, 2, .12, .25), solid({ metalness: .3, roughness: .45, envMapIntensity: .55, map: paint(Math.round(trackLength * 80), 160, (x, w, h) => {
    x.fillStyle = '#d6d9dc'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) { x.fillStyle = '#0f1215'; sign(x, String(i + 1), (.7 + OP.gap * (i + .5)) * 80, h / 2 + 8, 84); if (i) { x.fillStyle = '#9aa3ac'; x.fillRect((.7 + OP.gap * i) * 80 - 2, 24, 4, h - 48); } }
  }) })));

  const orange = new THREE.MeshBasicMaterial({ color: '#ff7a1a', toneMapped: false });
  const flat = points => { const s = new THREE.Shape(); points.forEach(([u, v], i) => (i ? s.lineTo(u, v) : s.moveTo(u, v))); return new THREE.ExtrudeGeometry(s, { depth: .06, bevelEnabled: false }).rotateX(-Math.PI / 2); };
  const arrows = {};
  for (const who of ['A', 'B']) {
    const node = new THREE.Group();
    const shaft = new THREE.Mesh(flat([[0, -.2], [1, -.2], [1, .2], [0, .2]]), orange);
    const head = new THREE.Mesh(flat([[0, -.72], [1.25, 0], [0, .72]]), orange);
    node.add(shaft, head);
    group.add(node);
    arrows[who] = { node: node, shaft: shaft, head: head };
  }

  const slotOf = i => ({ u: P.track[0] + (i - 2.5) * OP.gap, h: FLOOR + OP.h / 2, v: P.track[1] + 1 + .14 + OP.d / 2 });
  const homeOf = (who, i) => ({ u: P.home[who][0] + (i - 1) * (OP.w + .1), h: FLOOR + OP.h / 2, v: P.home[who][1] });
  const keyOf = (lock, owner, extra) => (owner ? { u: P.hand[owner][0] + KEY.u, h: FLOOR + .22, v: P.hand[owner][1] + (lock ? -1 : 1) * KEY.row } : { u: P.album[lock][0] + KEY.u + (extra ? .3 : 0), h: FLOOR + .3 + (extra ? .34 : 0), v: P.album[lock][1] + KEY.back - (extra ? .34 : 0) });
  const shotOf = (who, album) => ({ u: P.album[album][0] + (who === 'A' ? -1 : 1) * SHOT.u, h: FLOOR + .36, v: P.album[album][1] + SHOT.v });
  const waitingAt = (who, at) => state.waits.find(wait => wait.who === who && at >= wait.from - .01 && at < wait.to + .02);

  function refresh() {
    const count = state.ops.length;
    const at = clamp(state.at, 0, count);
    const k = Math.min(Math.floor(at), count);
    const t = at - k;
    const now = state.frames[k], then = state.frames[Math.min(k + 1, count)];
    P.album.forEach(([u, v], i) => {
      set(albums[i], u, FLOOR, v);
      const owner = t < .55 ? now.keys[i] : then.keys[i];
      rims[i].visible = owner !== null;
      if (owner) rims[i].material.color.set(INK[owner]);
      rims[i].position.set(u, FLOOR + .05, -v);
    });
    const works = ['A', 'B'].some(who => now.photo[who] !== then.photo[who]);
    for (const who of ['A', 'B']) {
      set(hands[who], P.hand[who][0], FLOOR, P.hand[who][1]);
      const a = shotOf(who, now.photo[who]), b = shotOf(who, then.photo[who]), e = ease((t - .1) / .5);
      set(photos[who], lerp(a.u, b.u, e), a.h + Math.sin(Math.PI * e) * (a.u === b.u ? 0 : who === 'A' ? 3.2 : 1.7), a.v, SHOT.size);
    }
    keys.forEach((key, i) => {
      const lock = i % 2, extra = i > 1;
      const a = keyOf(lock, now.keys[i], extra), b = keyOf(lock, then.keys[i], extra), moves = now.keys[i] !== then.keys[i];
      const e = works ? ease((t - .62) / .34) : ease((t - .16) / .78);
      const tug = state.tug > 0 && now.keys[i] ? Math.sin(Math.PI * Math.min(1, (1 - state.tug) * 1.15)) : 0;
      set(key, lerp(a.u, b.u, e) + tug * Math.sin(state.tug * 30) * .16, lerp(a.h, b.h, e) + tug * .7 + (moves ? Math.sin(Math.PI * e) * 2.2 : 0) + (extra ? (1 - ease(state.spare)) * 6 : 0), lerp(a.v, b.v, e), KEY.size * (extra ? ease(state.spare) : 1));
    });

    set(track, P.track[0], FLOOR, P.track[1], state.shown);
    const seats = {}, used = { A: 0, B: 0 };
    for (let i = 0; i <= k && i < count; i++) { const { who, index } = state.ops[i]; if (index !== undefined && (i < k || t > 0)) { seats[who + index] = { slot: i, part: i < k ? 1 : ease(t / .34) }; used[who]++; } }
    for (const who of ['A', 'B']) [...state.plan[who], 2].forEach((lock, i) => {
      const from = homeOf(who, i), taken = seats[who + i];
      let { u, h, v } = from;
      if (taken) { const to = slotOf(taken.slot); u = lerp(from.u, to.u, taken.part); v = lerp(from.v, to.v, taken.part); h += Math.sin(Math.PI * taken.part) * 1.9; }
      else if (i === used[who]) h += state.lift[who] * .42;
      if (!taken && i === used[who] && state.shake[who] > 0) u += Math.sin(state.shake[who] * 34) * state.shake[who] * .5;
      set(bricks[who][lock], u, h, v, state.shown);
    });

    for (const who of ['A', 'B']) {
      const { node, shaft, head } = arrows[who], reach = ease(state.pull[who]), aim = state.waits.find(wait => wait.who === who);
      node.visible = reach > .02 && Boolean(aim);
      if (!node.visible) continue;
      const tail = keyOf(aim.lock, who), tip = keyOf(aim.lock, who === 'A' ? 'B' : 'A'), way = Math.sign(tip.u - tail.u);
      const from = tail.u - way * .4, long = Math.max(.1, (Math.abs(tip.u - from) - (way > 0 ? 2.3 : 2.55)) * reach);
      node.position.set(from, FLOOR + .34, -tail.v);
      node.rotation.y = way > 0 ? 0 : Math.PI;
      shaft.scale.x = Math.max(.01, long - 1.2);
      head.position.x = long - 1.25;
    }
  }

  function tick(dt, jump) {
    let moved = false;
    const near = (value, goal, speed) => { if (Math.abs(goal - value) < .004) return goal; moved = true; return jump ? goal : value + (goal - value) * (1 - Math.exp(-dt * speed)); };
    for (const who of ['A', 'B']) {
      const lift = near(state.lift[who], state.want[who], 13), pull = near(state.pull[who], waitingAt(who, state.at) ? 1 : 0, 12);
      if (lift !== state.lift[who] || pull !== state.pull[who]) moved = true;
      state.lift[who] = lift;
      state.pull[who] = pull;
      if (state.shake[who] > 0) { state.shake[who] = jump ? 0 : Math.max(0, state.shake[who] - dt * 2.2); moved = true; }
    }
    if (state.tug > 0) { state.tug = jump ? 0 : Math.max(0, state.tug - dt * 1.7); moved = true; }
    return moved;
  }

  function anchor(name) {
    const who = name.slice(-1), i = Number(who);
    if (name.startsWith('album')) return { u: P.album[i][0], h: FLOOR + .5, v: P.album[i][1] + ALBUM.d / 2 + .3 };
    if (name.startsWith('hand')) return { u: P.hand[who][0], h: FLOOR + .5, v: P.hand[who][1] + HAND.d / 2 + .3 };
    if (name.startsWith('under')) return { u: P.hand[who][0], h: FLOOR, v: P.hand[who][1] - HAND.d / 2 - .2 };
    if (name.startsWith('home')) return { u: P.home[who][0], h: FLOOR + OP.h, v: P.home[who][1] + OP.d / 2 };
    if (name.startsWith('slot')) { const spot = slotOf(i); return { u: spot.u, h: FLOOR + OP.h + .15, v: spot.v + OP.d / 2 }; }
    if (name === 'rail') return { u: P.track[0], h: FLOOR + .2, v: P.track[1] + 2.5 };
    if (name === 'belt') return { u: 0, h: FLOOR, v: P.hand.A[1] - HAND.d / 2 - .2 };
    if (name === 'ring') return { u: 0, h: FLOOR + .5, v: P.hand.A[1] + HAND.d / 2 + .3 };
    return { u: 0, h: 0, v: 0 };
  }
  function hit(caster, world) {
    const over = (spot, half, deep) => caster.ray.intersectsBox(new THREE.Box3().setFromPoints([world(spot[0] - half, 0, spot[1] - deep), world(spot[0] + half, 1.6, spot[1] + deep)]));
    for (const who of ['A', 'B']) if ((state.shown > .5 && over(P.home[who], 4.6, 1.5)) || over(P.hand[who], HAND.w / 2, HAND.d / 2)) return who;
    return null;
  }
  function setLayout(name) { P = PLACES[name]; }

  const vital = [...keys, photos.A, photos.B, ...Object.values(bricks).flat()];
  return { group, state, start, refresh, tick, anchor, hit, setLayout, vital };
}
