/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
import { makeKey } from './key.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => { const x = clamp(t); return x * x * (3 - 2 * x); };

const INK = { A: '#2c69a6', B: '#1f7a5a', none: '#8d98a3' };
const OPS = ['LOAD', 'ADD', 'STORE'];
const WORDS = { LOAD: '讀取', ADD: '加1', STORE: '寫回' };
const TILE = { w: 4.7, h: .8 };
const OP = { w: 2.9, h: .74, d: 2.3, gap: 3.1 };
const SMALL = .82;
const PLACES = {
  wide: { plate: [0, 4.6], tray: { A: [-8.2, 4.6], B: [8.2, 4.6] }, photo: { A: [-15, 4.6], B: [15, 4.6] }, photoSize: .86, home: { A: [-10.9, -1.7], B: [10.9, -1.7] }, key: { none: [0, -1.4], aside: [-5.6, -1.4], A: [-8.4, .75], B: [8, .75] }, gone: [0, -1.1], track: [0, -7.1], duel: [[-2.4, 3.4], [-2.4, -4.6]], sum: [12.6, 1.9] },
  tall: { plate: [0, 10], tray: { A: [-5.2, 3.7], B: [5.2, 3.7] }, photo: { A: [-7.1, 13], B: [7.1, 13] }, photoSize: .64, home: { A: [-5.1, -2.2], B: [5.1, -2.2] }, key: { none: [-.9, -4.85], aside: [-.9, -4.85], A: [-5.5, .2], B: [4.9, .2] }, low: true, gone: [0, 4.6], track: [0, -10], duel: [[0, 3.6], [0, -8.4]], sum: [6.8, 6.6] }
};

export function createCounter(THREE, tools) {
  const { plate, solid, metal, paint, carve, shaded, decal, makePhoto, RoundedBoxGeometry, FLOOR } = tools;
  const group = new THREE.Group();
  group.visible = false;
  tools.group.add(group);
  let P = PLACES.wide;
  const state = { ops: [], frames: [{ shared: 0, owner: 'none', A: null, B: null, key: null, gone: null }], at: 0, people: ['A', 'B'], photos: { A: 1, B: 1 }, shown: 1, key: 0, lift: { A: 0, B: 0 }, want: { A: 0, B: 0 }, shake: { A: 0, B: 0 }, wait: { A: false, B: false }, look: null, glow: 0, rows: [], duel: 0 };

  const add = mesh => { shaded(mesh); group.add(mesh); return mesh; };
  const base = plate(6.2, 6.2, .34, .7);
  const trayShape = plate(5, 5, .22, .6);
  const dark = solid({ color: '#3a424b', roughness: .5, metalness: .25, envMapIntensity: .6 });
  const pale = who => solid({ color: INK[who], roughness: .6, metalness: .1, envMapIntensity: .5 });
  const home = add(new THREE.Mesh(base, dark));
  const trays = { A: add(new THREE.Mesh(trayShape, pale('A'))), B: add(new THREE.Mesh(trayShape, pale('B'))) };
  const photos = { A: makePhoto('grey', 'blue', false), B: makePhoto('grey', 'green', false) };
  group.add(photos.A, photos.B);

  const slab = carve(new RoundedBoxGeometry(TILE.w, TILE.h, TILE.w, 3, .16));
  const skins = {};
  function skin(value, owner, old) {
    const key = value + owner + (old ? 'x' : '');
    if (!skins[key]) {
      skins[key] = metal(paint(420, 420, (x, w, h) => {
        x.fillStyle = old ? '#8f979f' : INK[owner]; x.fillRect(0, 0, w, h);
        x.fillStyle = old ? '#b4bac0' : '#f2f4f6'; x.beginPath(); x.roundRect(26, 26, w - 52, h - 52, 26); x.fill();
        x.fillStyle = old ? '#828a92' : '#15181c'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 300px "Backstage TC", sans-serif'; x.fillText(String(value), w / 2, h / 2 + 14);
        if (old) { x.strokeStyle = '#5c646c'; x.lineWidth = 16; x.lineCap = 'round'; x.beginPath(); x.moveTo(78, h - 92); x.lineTo(w - 78, 92); x.stroke(); }
      }));
      skins[key].metalness = .08;
    }
    return skins[key];
  }
  const tiles = {};
  for (const name of ['shared', 'A', 'B', 'move', 'gone', 'sum0', 'sum1']) { tiles[name] = add(new THREE.Mesh(slab, skin(0, 'none'))); tiles[name].visible = false; }
  const halo = decal(7.4, 7.4, paint(256, 256, x => { x.strokeStyle = '#ff7a1a'; x.lineWidth = 10; x.beginPath(); x.roundRect(16, 16, 224, 224, 34); x.stroke(); }), group);

  const brick = carve(new RoundedBoxGeometry(OP.w, OP.h, OP.d, 2, .1));
  const drawOp = (x, op, cx, cy, s) => {
    x.lineWidth = s * .11; x.lineCap = x.lineJoin = 'round';
    if (op === 'LOAD') { x.beginPath(); x.moveTo(cx - s * .5, cy); x.quadraticCurveTo(cx, cy - s * .52, cx + s * .5, cy); x.quadraticCurveTo(cx, cy + s * .52, cx - s * .5, cy); x.stroke(); x.beginPath(); x.arc(cx, cy, s * .13, 0, 7); x.fill(); }
    if (op === 'ADD') { x.beginPath(); x.moveTo(cx - s * .34, cy); x.lineTo(cx + s * .34, cy); x.moveTo(cx, cy - s * .34); x.lineTo(cx, cy + s * .34); x.stroke(); }
    if (op === 'STORE') { x.beginPath(); x.moveTo(cx - s * .42, cy + s * .42); x.lineTo(cx - s * .34, cy + s * .1); x.lineTo(cx + s * .18, cy - s * .42); x.lineTo(cx + s * .42, cy - s * .18); x.lineTo(cx - s * .1, cy + s * .34); x.closePath(); x.stroke(); }
  };
  const bricks = { A: [], B: [] };
  for (const who of ['A', 'B']) OPS.forEach(op => {
    const material = metal(paint(400, 316, (x, w, h) => {
      x.fillStyle = INK[who]; x.fillRect(0, 0, w, h);
      x.fillStyle = x.strokeStyle = '#ffffff';
      drawOp(x, op, w / 2, h * .32, 120);
      x.textAlign = 'center'; x.font = '600 96px "Backstage TC", sans-serif'; x.fillText(WORDS[op], w / 2, h * .87);
    }));
    bricks[who].push(add(new THREE.Mesh(brick, material)));
  });
  const twins = [0, 1].map(() => ({ A: bricks.A.map(mesh => add(new THREE.Mesh(brick, mesh.material))), B: bricks.B.map(mesh => add(new THREE.Mesh(brick, mesh.material))) }));
  const trackLength = OP.gap * 6 + 1.4;
  const track = add(new THREE.Mesh(plate(trackLength, 2, .12, .25), solid({ metalness: .3, roughness: .45, envMapIntensity: .55, map: paint(Math.round(trackLength * 80), 160, (x, w, h) => {
    x.fillStyle = '#d6d9dc'; x.fillRect(0, 0, w, h);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let i = 0; i < 6; i++) { const cx = (.7 + OP.gap * (i + .5)) * 80; x.fillStyle = '#0f1215'; x.font = '600 84px "Backstage TC", sans-serif'; x.fillText(String(i + 1), cx, h / 2 + 8); if (i) { x.fillStyle = '#9aa3ac'; x.fillRect((.7 + OP.gap * i) * 80 - 2, 24, 4, h - 48); } }
  }) })));

  const rails = [0, 1].map(() => add(new THREE.Mesh(track.geometry, track.material)));

  const key = makeKey(THREE, tools, '#c79a3e');
  group.add(key);

  const set = (mesh, u, h, v, size = 1) => { mesh.position.set(u, h, -v); mesh.scale.setScalar(size); mesh.visible = size > .01; };
  const rest = FLOOR + .22 + TILE.h * SMALL / 2 + .1;
  const seatOf = name => (name === 'plate' ? { u: P.plate[0], h: FLOOR + .34 + .1 + TILE.h / 2, v: P.plate[1], size: 1 } : { u: P.tray[name][0], h: rest, v: P.tray[name][1], size: SMALL });
  const slotOf = (i, line = P.track) => ({ u: line[0] + (i - 2.5) * OP.gap, h: FLOOR + OP.h / 2, v: line[1] + 1 + .14 + OP.d / 2 });
  const sumOf = row => ({ u: P.duel[row][0] + P.sum[0], h: FLOOR + TILE.h / 2 + .02, v: P.duel[row][1] + P.sum[1] });
  const homeOf = (who, i) => ({ u: P.home[who][0] + (i - 1) * (OP.w + .1), h: FLOOR + OP.h / 2, v: P.home[who][1] });
  const goneOf = () => ({ u: P.gone[0], h: FLOOR + TILE.h * SMALL / 2 + .02, v: P.gone[1] });

  function flat(mesh) { mesh.rotation.set(0, 0, 0); }
  function wear(mesh, value, owner, old) { const wanted = skin(value, owner, old); if (mesh.material !== wanted) mesh.material = wanted; }

  function refresh() {
    const count = state.ops.length;
    const at = clamp(state.at, 0, count);
    const k = Math.min(Math.floor(at), count);
    const t = at - k;
    const now = state.frames[k];
    const op = t > 0 ? state.ops[k] : null;
    const duel = ease(state.duel), rest = 1 - duel;
    refreshDuel(duel);
    if (rest < .01) { for (const mesh of [home, trays.A, trays.B, photos.A, photos.B, track, key, halo, ...bricks.A, ...bricks.B, tiles.shared, tiles.A, tiles.B, tiles.move, tiles.gone]) mesh.visible = false; return; }
    set(home, P.plate[0], FLOOR, P.plate[1], rest);
    for (const who of ['A', 'B']) {
      const on = state.people.includes(who);
      set(trays[who], P.tray[who][0], FLOOR, P.tray[who][1], on ? rest : 0);
      set(photos[who], P.photo[who][0], FLOOR, P.photo[who][1], on ? P.photoSize * rest : 0);
      photos[who].userData.reach(state.photos[who]);
    }
    set(track, P.track[0], FLOOR, P.track[1], state.shown * rest);

    for (const name of ['shared', 'A', 'B', 'move', 'gone']) { tiles[name].visible = false; flat(tiles[name]); }
    const middle = seatOf('plate');
    wear(tiles.shared, now.shared, now.owner);
    set(tiles.shared, middle.u, middle.h, middle.v);
    for (const who of ['A', 'B']) if (now[who] !== null && state.people.includes(who)) { const seat = seatOf(who); wear(tiles[who], now[who], who); set(tiles[who], seat.u, seat.h, seat.v, seat.size); }
    if (now.gone) { const spot = goneOf(); wear(tiles.gone, now.gone.value, now.gone.owner, true); set(tiles.gone, spot.u, spot.h, spot.v, SMALL); tiles.gone.rotation.y = .16; }

    if (op) {
      const e = clamp((t - .16) / .84);
      const seat = seatOf(op.who);
      if (op.op === 'LOAD') {
        const m = ease(e);
        wear(tiles.move, op.value, op.who);
        set(tiles.move, lerp(middle.u, seat.u, m), lerp(middle.h + .3, seat.h, m) + Math.sin(Math.PI * m) * 2.6, lerp(middle.v, seat.v, m), lerp(1, SMALL, m));
        if (e <= .001) tiles.move.visible = false;
      }
      if (op.op === 'ADD') {
        const m = ease(e);
        wear(tiles[op.who], m < .5 ? op.before : op.value, op.who);
        set(tiles[op.who], seat.u, seat.h + Math.sin(Math.PI * m) * 2.3, seat.v, seat.size);
        tiles[op.who].rotation.x = m < .5 ? Math.PI * m : Math.PI * (m - 1);
      }
      if (op.op === 'STORE') {
        const fly = ease(e / .5), fall = clamp((e - .52) / .16), push = ease((e - .5) / .42);
        wear(tiles.move, op.value, op.who);
        set(tiles.move, lerp(seat.u, middle.u, fly), lerp(seat.h + .3, middle.h + 2.4, fly) - fall * fall * 2.4, lerp(seat.v, middle.v, fly), lerp(SMALL, 1, fly));
        if (e <= .001) tiles.move.visible = false;
        const spot = goneOf();
        const keep = op.lost ? 1 : 1 - ease((e - .74) / .26);
        wear(tiles.shared, now.shared, now.owner, op.lost && e > .82);
        set(tiles.shared, lerp(middle.u, spot.u, push), lerp(middle.h, spot.h, clamp(push * 1.5 - .5)), lerp(middle.v, spot.v, push), lerp(1, SMALL, push) * keep);
        tiles.shared.rotation.y = .16 * push;
        tiles.shared.rotation.x = Math.sin(Math.PI * push) * .22;
        if (now.gone && op.lost) tiles.gone.visible = false;
      }
    }

    const used = { A: 0, B: 0 };
    const seats = {};
    for (let i = 0; i <= k && i < count; i++) { const item = state.ops[i]; if (i < k || t > 0) { seats[item.who + item.index] = { slot: i, part: i < k ? 1 : ease(t / .34) }; used[item.who]++; } }
    for (const who of ['A', 'B']) bricks[who].forEach((mesh, i) => {
      const from = homeOf(who, i), taken = seats[who + i];
      let u = from.u, h = from.h, v = from.v;
      if (taken) { const to = slotOf(taken.slot); u = lerp(from.u, to.u, taken.part); v = lerp(from.v, to.v, taken.part); h += Math.sin(Math.PI * taken.part) * 1.9; if (state.look === taken.slot) h += .35; }
      else if (i === used[who]) h += state.lift[who] * .42;
      if (!taken && state.shake[who] > 0) u += Math.sin(state.shake[who] * 34) * state.shake[who] * .5;
      set(mesh, u, h, v, state.people.includes(who) ? state.shown * rest : 0);
    });
    if (duel > .01) for (const name of ['shared', 'A', 'B', 'gone']) tiles[name].scale.multiplyScalar(rest);
    const from = now.key || 'none', held = op && op.grab ? op.who : from, then = op ? state.frames[k + 1].key || 'none' : from;
    const early = t < .5, spin = early ? from : held, goal = early ? held : then;
    const e = spin === goal ? 0 : early ? ease(t / .3) : ease((t - .68) / .32);
    const make = now.gone ? 1 : op && op.lost ? ease((t - .3) / .25) : 0;
    const rest0 = [lerp(P.key.none[0], P.key.aside[0], make), lerp(P.key.none[1], P.key.aside[1], make)];
    const a = spin === 'none' ? rest0 : P.key[spin], b = goal === 'none' ? rest0 : P.key[goal];
    const grip = (goal === 'none' ? 0 : e) + (spin === 'none' ? 0 : 1 - e);
    set(key, lerp(a[0], b[0], e), FLOOR + .05 + Math.sin(Math.PI * e) * 1.4 + (1 - ease(state.key)) * 6, lerp(a[1], b[1], e), state.key * rest * lerp(1, .74, grip));

    halo.position.set(P.plate[0], FLOOR + .035, -P.plate[1]);
    halo.material.opacity = state.glow;
    halo.visible = state.glow > .01;
  }

  function refreshDuel(duel) {
    [0, 1].forEach(row => {
      const show = state.rows[row], line = P.duel[row], size = show ? duel : 0;
      set(rails[row], line[0], FLOOR, line[1], size);
      const sum = tiles['sum' + row], place = sumOf(row);
      sum.visible = false;
      for (const who of ['A', 'B']) for (const mesh of twins[row][who]) mesh.visible = false;
      if (size < .01) return;
      const end = show.frames[show.frames.length - 1];
      wear(sum, end.shared, end.owner);
      set(sum, place.u, place.h, place.v, size);
      show.ops.forEach((op, i) => { const spot = slotOf(i, line); set(twins[row][op.who][op.index], spot.u, spot.h, spot.v, size); });
    });
  }

  function tick(dt, jump) {
    let moved = false;
    const near = (value, goal, speed) => { if (Math.abs(goal - value) < .004) return goal; moved = true; return jump ? goal : value + (goal - value) * (1 - Math.exp(-dt * speed)); };
    for (const who of ['A', 'B']) {
      const lift = near(state.lift[who], state.want[who], 13);
      if (lift !== state.lift[who]) moved = true;
      state.lift[who] = lift;
      if (state.shake[who] > 0) { state.shake[who] = jump ? 0 : Math.max(0, state.shake[who] - dt * 2.2); moved = true; }
    }
    const k = Math.floor(state.at), t = state.at - k, op = state.ops[k];
    const busy = op && t > .1 && t < .97 && op.op !== 'ADD' ? 1 : 0;
    const glow = near(state.glow, busy, 12);
    if (glow !== state.glow) moved = true;
    state.glow = glow;
    return moved;
  }

  const top = .15;
  function anchor(name) {
    if (name === 'plate') return { u: P.plate[0], h: FLOOR + 1.2, v: P.plate[1] + 3.2 };
    if (name === 'gone' && P.low) { const spot = goneOf(); return { u: spot.u, h: FLOOR, v: spot.v - TILE.w * SMALL / 2 - .1 }; }
    if (name === 'gone') { const spot = goneOf(); return { u: spot.u + TILE.w * SMALL / 2 + .5, h: FLOOR + .4, v: spot.v }; }
    if (name === 'rail') return { u: P.track[0], h: FLOOR + .2, v: P.track[1] + 2.5 };
    if (name === 'hold') { const line = P.duel[1]; return { u: slotOf(1.35, line).u, h: FLOOR + OP.h, v: line[1] + 1.4 + OP.d }; }
    if (name === 'keytop') { const spot = P.key[state.frames[Math.min(Math.floor(state.at), state.ops.length)].key || 'none']; return { u: spot[0], h: FLOOR + .3, v: spot[1] + 1.3 }; }
    if (name === 'key') { const spot = P.key[state.frames[Math.min(Math.floor(state.at), state.ops.length)].key || 'none']; return P.low ? { u: spot[0] + 3.2, h: FLOOR + .3, v: spot[1] } : { u: spot[0] + 3.4, h: FLOOR + .3, v: spot[1] }; }
    const who = name.slice(-1);
    if (name.startsWith('tray')) return { u: P.tray[who][0] * (P.low ? 1.32 : 1), h: FLOOR + 1, v: P.tray[who][1] + 2.6 };
    if (name.startsWith('photo')) return { u: P.photo[who][0], h: FLOOR + top, v: P.photo[who][1] + 2.4 * P.photoSize };
    if (name.startsWith('home')) return { u: P.home[who][0], h: FLOOR + OP.h, v: P.home[who][1] + OP.d / 2 };
    if (name.startsWith('line')) { const line = P.duel['AB'.indexOf(who)]; return { u: line[0] - trackLength / 2 + 2, h: FLOOR + OP.h, v: line[1] + 1.4 + OP.d }; }
    if (name.startsWith('beside')) { const place = sumOf('AB'.indexOf(who)); return { u: place.u + TILE.w / 2 + 1.2, h: FLOOR + .3, v: place.v }; }
    if (name.startsWith('sum')) { const place = sumOf('AB'.indexOf(who)); return { u: place.u, h: FLOOR + TILE.h, v: place.v + TILE.w / 2 }; }
    if (name.startsWith('next')) { const spot = slotOf(Number(name.slice(4))); return { u: spot.u + OP.w / 2 + .5, h: FLOOR + .3, v: spot.v }; }
    if (name.startsWith('slot')) { const spot = slotOf(Number(name.slice(4))); return { u: spot.u, h: FLOOR + OP.h + .6, v: spot.v + OP.d / 2 }; }
    return { u: 0, h: 0, v: 0 };
  }
  function hit(caster, world) {
    const over = (u0, u1, v0, v1) => caster.ray.intersectsBox(new THREE.Box3().setFromPoints([world(u0, 0, v0), world(u1, 1.7, v1)]));
    for (let i = 0; i < Math.floor(state.at + 1e-6); i++) { const spot = slotOf(i); if (over(spot.u - OP.w / 2, spot.u + OP.w / 2, spot.v - OP.d / 2, spot.v + OP.d / 2)) return 'slot' + i; }
    for (const who of state.people) {
      const spot = P.home[who], tray = P.tray[who];
      if (over(spot[0] - 4.6, spot[0] + 4.6, spot[1] - 1.5, spot[1] + 1.5) || over(tray[0] - 2.6, tray[0] + 2.6, tray[1] - 2.6, tray[1] + 2.6)) return who;
    }
    return null;
  }
  function prepare() {
    for (const value of [0, 1, 2]) for (const owner of ['none', 'A', 'B']) { skin(value, owner); skin(value, owner, true); }
    return Object.values(skins);
  }
  function setLayout(name) { P = PLACES[name]; }

  const vital = [...Object.values(tiles), key, photos.A, photos.B, ...bricks.A, ...bricks.B, ...twins.flatMap(row => [...row.A, ...row.B])];
  return { group, state, refresh, tick, anchor, hit, prepare, setLayout, tiles, vital, trackLength };
}
