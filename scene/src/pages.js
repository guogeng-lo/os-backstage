/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => { const x = clamp(t); return x * x * (3 - 2 * x); };

const CARD = { w: 4.6, h: .5 };
const REQ = { w: 2.3, h: .6, d: 2.9 };
const PLACES = {
  wide: {
    ssd: [-10.9, 5.2], ssdSize: n => [7, n > 4 ? 9.6 : 6.8], home: (i, n) => [-10.9 + (i % 2 ? 1.45 : -1.45), 5.2 + ((n > 4 ? 2 : 1) - 2 * Math.floor(i / 2)) * 1.45], small: .6,
    memory: 5.2, whole: [0, -3.2], slot: i => -2.1 + i * 5.9, per: 12, rail: [-4.7], gap: n => (n > 6 ? 2.75 : 3.1), duel: [[6], [-2.6]], duelGap: n => (n > 6 ? 2.75 : 3.1)
  },
  tall: {
    whole: [0, -5.6], ssd: [0, 12.4], ssdSize: () => [18.6, 4.6], home: (i, n) => [(i - (n - 1) / 2) * 3.5, 12.4], small: .7,
    memory: 2.6, slot: (i, count) => (i - (count - 1) / 2) * 4.95, per: 6, rail: [-6.4, -10.4], gap: () => 3.1, duel: [[9.4, 5.6], [-3.4, -7.2]], duelGap: () => 3.1
  }
};

export function createPages(THREE, tools) {
  const { plate, solid, metal, paint, carve, shaded, decal, drawScenery, PICTURES, RoundedBoxGeometry, FLOOR } = tools;
  const group = new THREE.Group();
  group.visible = false;
  tools.group.add(group);
  let P = PLACES.wide;
  const state = { list: [], steps: [], at: 0, count: 3, kinds: 4, open: 0, shown: 1, look: -1, want: [0, 0, 0, 0], lift: [0, 0, 0, 0], rows: [], duel: 0, whole: 0, ink: 0, kept: 0, leave: 0, how: 'drop' };
  const add = mesh => { shaded(mesh); group.add(mesh); return mesh; };
  const set = (mesh, u, h, v, size = 1) => { mesh.position.set(u, h, -v); mesh.scale.setScalar(size); mesh.visible = size > .01; };

  const ssdMaterial = solid({ color: '#3f4851', roughness: .45, metalness: .35, envMapIntensity: .7 });
  const trayMaterial = solid({ color: '#30567c', roughness: .55, metalness: .15, envMapIntensity: .55 });
  const wellMaterial = solid({ color: '#234361', roughness: .7, metalness: .1, envMapIntensity: .35 });
  const shapes = {};
  const shape = (w, d, h, r) => shapes[[w, d, h]] || (shapes[[w, d, h]] = plate(w, d, h, r));
  const ssd = add(new THREE.Mesh(shape(7, 9.4, .4, .7), ssdMaterial));
  const tray = add(new THREE.Mesh(shape(18.6, 6.6, .3, .6), trayMaterial));
  const wells = [0, 1, 2, 3].map(() => add(new THREE.Mesh(shape(5, 5, .06, .4), wellMaterial)));

  const slab = carve(new RoundedBoxGeometry(CARD.w, CARD.h, CARD.w, 3, .16));
  const arts = [1, 2, 3, 4, 5].map(number => {
    const material = metal(paint(400, 400, (x, w, h) => {
      x.fillStyle = '#f2f4f6'; x.fillRect(0, 0, w, h);
      x.save(); x.beginPath(); x.roundRect(20, 20, w - 40, h - 40, 22); x.clip();
      if (number < 5) drawScenery(x, 20 - (number % 2 ? 0 : 360), 20 - (number > 2 ? 360 : 0), 720, 720, PICTURES.blue);
      else drawScenery(x, 20, 20, 360, 360, PICTURES.green);
      x.restore();
      x.fillStyle = '#15181c'; x.beginPath(); x.roundRect(20, 20, 150, 168, [22, 0, 30, 0]); x.fill();
      x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 138px "Backstage TC", sans-serif'; x.fillText(String(number), 95, 112);
    }));
    material.metalness = .05;
    material.roughness = .6;
    return material;
  });
  const homes = arts.map(material => add(new THREE.Mesh(slab, material)));
  const cards = [0, 1, 2, 3, 4, 5].map(() => add(new THREE.Mesh(slab, arts[0])));

  const pen = new THREE.CatmullRomCurve3([[-1.55, .55], [-1.1, 1.25], [-.35, 1.3], [.1, .5], [.45, -.35], [.95, -.2], [1.05, .6], [.75, 1.25], [1.6, 1.05]].map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const inkMaterial = solid({ color: '#d3352b', roughness: .5, metalness: .05 });
  const strokes = [0, 1].map(() => { const mesh = new THREE.Mesh(new THREE.TubeGeometry(pen, 72, .13, 8, false), inkMaterial); mesh.visible = false; group.add(mesh); return mesh; });
  const long = strokes[0].geometry.index.count;
  function draw(mesh, card, part) {
    mesh.visible = card.visible && part > .01;
    if (!mesh.visible) return;
    mesh.geometry.setDrawRange(0, Math.floor(long * clamp(part) / 48) * 48);
    mesh.position.copy(card.position);
    mesh.position.y += CARD.h / 2 * card.scale.x;
    mesh.scale.set(card.scale.x, card.scale.x * .3, card.scale.x);
  }

  const brick = carve(new RoundedBoxGeometry(REQ.w, REQ.h, REQ.d, 2, .1));
  const LOOKS = { back: ['#59636d', '#ffffff', ''], wait: ['#e7eaed', '#15181c', ''], fetch: ['#15181c', '#ffffff', '去拿'], have: ['#f4f6f8', '#15181c', '已經在'] };
  const skins = {};
  function skin(look, number) {
    const key = look + (look === 'back' ? '' : number);
    if (!skins[key]) {
      const [base, ink, word] = LOOKS[look];
      skins[key] = metal(paint(320, 404, (x, w, h) => {
        x.fillStyle = base; x.fillRect(0, 0, w, h);
        x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.font = '600 190px "Backstage TC", sans-serif'; x.fillText(look === 'back' ? '？' : String(number), w / 2, word ? 150 : h / 2 + 10);
        if (!word) return;
        x.fillStyle = look === 'fetch' ? '#ff7a1a' : '#cfd5da'; x.beginPath(); x.roundRect(24, 280, w - 48, 98, 20); x.fill();
        x.fillStyle = '#15181c'; x.font = '600 ' + (word.length > 2 ? 76 : 84) + 'px "Backstage TC", sans-serif'; x.fillText(word, w / 2, 332);
      }));
      skins[key].metalness = .06;
    }
    return skins[key];
  }
  const requests = Array.from({ length: 24 }, () => add(new THREE.Mesh(brick, skin('back', 0))));
  const railMaterial = solid({ color: '#d0d4d8', metalness: .3, roughness: .45, envMapIntensity: .55 });
  const rails = [0, 1, 2, 3].map(() => add(new THREE.Mesh(shape(20, 1.1, .12, .25), railMaterial)));
  const halo = decal(6.6, 6.6, paint(256, 256, x => { x.strokeStyle = '#ff7a1a'; x.lineWidth = 11; x.beginPath(); x.roundRect(16, 16, 224, 224, 34); x.stroke(); }), group);
  const spotlight = decal(3.2, 3.9, paint(200, 244, x => { x.strokeStyle = '#ff7a1a'; x.lineWidth = 13; x.beginPath(); x.roundRect(10, 10, 180, 224, 26); x.stroke(); }), group);

  const homeOf = page => {
    const [u, v] = P.home(page - 1, state.kinds);
    const seat = { u: u, h: FLOOR + .4 + .1 + CARD.h * P.small / 2, v: v, size: P.small };
    if (state.whole <= 0) return seat;
    const part = clamp((1 - state.whole) * 1.75 - .25 * (page - 1)), e = ease((part - .3) / .7), gap = 2.05 + .45 * ease(part / .3);
    const big = { u: P.whole[0] + (page % 2 ? -gap : gap), v: P.whole[1] + (page < 3 ? gap : -gap) };
    return { u: lerp(big.u, seat.u, e), h: lerp(FLOOR + .3, seat.h, e) + Math.sin(Math.PI * e) * 2.4, v: lerp(big.v, seat.v, e), size: lerp(.9, seat.size, e) };
  };
  const slotOf = i => ({ u: P.slot(i, state.count), h: FLOOR + .42 + CARD.h / 2, v: P.memory, size: 1 });
  function reqOf(i, row = -1) {
    const n = row >= 0 && state.rows[row] ? state.rows[row].list.length : state.list.length || 6;
    const lines = row < 0 ? P.rail : P.duel[row];
    const gap = row < 0 ? P.gap(n) : P.duelGap(n);
    const per = Math.min(P.per, n);
    const line = Math.floor(i / per);
    const only = row < 0 && n <= per && lines.length > 1 ? (lines[0] + lines[1]) / 2 : lines[line];
    return { u: (i % per - (per - 1) / 2) * gap, h: FLOOR + REQ.h / 2 + .02, v: only };
  }
  const wear = (mesh, material) => { if (mesh.material !== material) mesh.material = material; };

  function refresh() {
    const duel = ease(state.duel), rest = 1 - duel;
    const total = state.steps.length;
    const at = clamp(state.at, 0, total);
    const k = Math.min(Math.floor(at + 1e-6), total);
    const t = at - k < 1e-5 ? 0 : at - k;
    const step = t > 0 ? state.steps[k] : null;
    const before = k > 0 ? state.steps[k - 1].frames : [null, null, null, null];

    set(ssd, P.ssd[0], FLOOR, P.ssd[1], rest);
    ssd.geometry = shape(...P.ssdSize(state.kinds), .4, .7);
    tray.geometry = shape(P === PLACES.wide ? state.count * 5.9 + .9 : state.count * 4.95 + .5, 6.6, .3, .6);
    const mid = (P.slot(0, state.count) + P.slot(state.count - 1, state.count)) / 2;
    set(tray, mid, FLOOR, P.memory, rest);
    wells.forEach((mesh, i) => { const seat = slotOf(i); mesh.geometry = P === PLACES.wide ? shape(5, 5, .06, .4) : shape(4.8, 5, .06, .4); set(mesh, seat.u, FLOOR + .33, seat.v, i < state.count ? rest : 0); });
    homes.forEach((mesh, i) => { const seat = homeOf(i + 1); set(mesh, seat.u, seat.h, seat.v, i < state.kinds ? seat.size * rest : 0); });

    halo.visible = spotlight.visible = false;
    cards.forEach(mesh => { mesh.visible = false; mesh.rotation.set(0, 0, 0); });
    for (let i = 0; i < state.count; i++) {
      if (before[i] === null || before[i] === undefined || rest < .01) continue;
      const seat = slotOf(i);
      let { u, h, v } = seat, size = rest;
      h += state.lift[i] * .9;
      if (step && step.frame === i) {
        if (step.hit) { const e = clamp((t - .15) / .7); h += Math.sin(Math.PI * e) * 1.5; ring(seat, Math.sin(Math.PI * clamp(t))); }
        else { const e = ease((t - .08) / .34); h += e * 3.2; v += e * 3; size *= 1 - e; }
      }
      if (state.leave > 0 && i === 0) {
        const to = homeOf(before[i]), e = ease(state.leave);
        if (state.how === 'drop') { h += e * 3.2; v -= e * 5; size *= 1 - ease((state.leave - .35) / .65); }
        else { u = lerp(u, to.u, e); h = lerp(h, to.h + .3, e) + Math.sin(Math.PI * e) * 3; v = lerp(v, to.v, e); size = state.leave >= 1 ? 0 : lerp(1, to.size, e); }
      }
      wear(cards[i], arts[before[i] - 1]);
      set(cards[i], u, h, v, size);
    }
    draw(strokes[0], cards[0], state.ink * rest);
    draw(strokes[1], homes[0], state.kept * rest);
    if (step && !step.hit && rest > .01) {
      const from = homeOf(step.page), to = slotOf(step.frame), e = ease((t - (step.evicted === null ? .1 : .34)) / (step.evicted === null ? .8 : .6));
      wear(cards[4], arts[step.page - 1]);
      set(cards[4], lerp(from.u, to.u, e), lerp(from.h + .2, to.h, e) + Math.sin(Math.PI * e) * 3, lerp(from.v, to.v, e), e > 0 ? lerp(from.size, 1, e) * rest : 0);
    }

    const lines = duel > .01 ? state.rows.length : 0;
    requests.forEach((mesh, index) => {
      mesh.visible = false;
      const row = Math.floor(index / 12), i = index % 12;
      if (lines) {
        const show = state.rows[row];
        if (!show || i >= show.list.length) return;
        const seat = reqOf(i, row), done = i < Math.floor(show.at + 1e-6);
        wear(mesh, skin(done ? (show.steps[i].hit ? 'have' : 'fetch') : 'wait', show.list[i]));
        set(mesh, seat.u, seat.h + (done ? 0 : 0), seat.v, duel);
        return;
      }
      if (row > 0 || i >= state.list.length) return;
      const seat = reqOf(i), done = i < k || (i === k && t > .9), turning = i === k && step ? clamp(t / .16) : 0;
      const facing = i < state.open || i < k || (i === k && turning > .5);
      wear(mesh, skin(done ? (state.steps[i].hit ? 'have' : 'fetch') : facing ? 'wait' : 'back', state.list[i]));
      set(mesh, seat.u, seat.h + Math.sin(Math.PI * turning) * .5 + (i === state.look && !step ? .25 : 0), seat.v, state.shown * rest);
      if ((i === k && step) || (i === state.look && !step)) { spotlight.visible = rest > .5; spotlight.position.set(seat.u, FLOOR + .05, -seat.v); spotlight.material.opacity = 1; }
    });
    rails.forEach((mesh, i) => {
      const row = lines ? Math.floor(i / P.duel[0].length) : -1;
      const n = lines ? (state.rows[row] ? state.rows[row].list.length : 0) : state.list.length;
      const per = Math.min(P.per, n), line = lines ? i % P.duel[0].length : i;
      if (!n || line >= Math.ceil(n / per)) { mesh.visible = false; return; }
      const seat = reqOf(line * per, row);
      mesh.geometry = shape(per * (lines ? P.duelGap(n) : P.gap(n)) + .6, 1.1, .12, .25);
      set(mesh, 0, FLOOR, seat.v - REQ.d / 2 - .72, lines ? duel : state.shown * rest);
    });
  }
  function ring(seat, power) { halo.visible = power > .02; halo.position.set(seat.u, FLOOR + .42, -seat.v); halo.material.opacity = power; }

  function tick(dt, jump) {
    let moved = false;
    state.want.forEach((goal, i) => {
      const value = state.lift[i];
      if (Math.abs(goal - value) < .004) { if (value !== goal) { state.lift[i] = goal; moved = true; } return; }
      state.lift[i] = jump ? goal : value + (goal - value) * (1 - Math.exp(-dt * 13));
      moved = true;
    });
    return moved;
  }

  function anchor(name) {
    if (name === 'ssd') return { u: P.ssd[0], h: FLOOR + 1, v: P.ssd[1] + P.ssdSize(state.kinds)[1] / 2 };
    if (name === 'memory') return { u: (P.slot(0, state.count) + P.slot(state.count - 1, state.count)) / 2, h: FLOOR + 1, v: P.memory + 3.3 };
    if (name.startsWith('slot')) { const seat = slotOf(Number(name.slice(4))); return { u: seat.u, h: FLOOR + 1, v: seat.v + 2.3 }; }
    if (name.startsWith('low')) { const seat = slotOf(Number(name.slice(3))); return { u: seat.u, h: FLOOR + .4, v: seat.v - (P === PLACES.tall ? 5.6 : 3.4) }; }
    if (name.startsWith('home')) { const seat = homeOf(Number(name.slice(4))); return { u: seat.u, h: seat.h + .2, v: seat.v + 1.4 }; }
    if (name === 'before') { const seat = reqOf(0); return { u: seat.u - REQ.w / 2 - .6, h: FLOOR + .3, v: seat.v }; }
    if (name.startsWith('req')) { const seat = reqOf(Number(name.slice(3))); return { u: seat.u, h: FLOOR + 1, v: seat.v + REQ.d / 2 }; }
    if (name.startsWith('line')) { const row = 'AB'.indexOf(name[4]), seat = reqOf(0, row); return { u: seat.u - REQ.w / 2, h: FLOOR + .8, v: seat.v + REQ.d / 2 }; }
    if (name.startsWith('at')) { const seat = reqOf(Number(name.slice(3)), 'AB'.indexOf(name[2])); return { u: seat.u, h: FLOOR + 1, v: seat.v + REQ.d / 2 }; }
    return { u: 0, h: 0, v: 0 };
  }
  function hit(caster, world) {
    const over = (u, v, half, deep) => caster.ray.intersectsBox(new THREE.Box3().setFromPoints([world(u - half, 0, v - deep), world(u + half, 1.6, v + deep)]));
    if (state.duel > .5) return null;
    for (let i = 0; i < state.count; i++) { const seat = slotOf(i); if (over(seat.u, seat.v, 2.4, 2.5)) return 'slot' + i; }
    for (let page = 1; page <= state.kinds; page++) { const seat = homeOf(page); if (over(seat.u, seat.v, 1.45, 1.45)) return 'home' + page; }
    return null;
  }
  function outline(i, row, last = i) {
    const seat = reqOf(i, row), wide = reqOf(last, row).u - seat.u, half = REQ.w / 2 + .12, deep = REQ.d / 2 + .12, high = FLOOR + REQ.h;
    return [[-half, high, deep], [half, high, deep], [half, high, -deep], [half, FLOOR, -deep], [-half, FLOOR, -deep], [-half, high, -deep]].map(([u, h, v]) => tools.world(seat.u + u + (u > 0 ? wide : 0), h, seat.v + v));
  }
  function prepare() {
    for (const look of ['wait', 'fetch', 'have']) for (let number = 1; number <= 5; number++) skin(look, number);
    return [...Object.values(skins), ...arts];
  }
  function setLayout(name) { P = PLACES[name]; }
  const vital = [...cards, ...homes, ...requests];
  return { art: n => arts[n - 1].map.image, group, state, refresh, tick, anchor, hit, prepare, setLayout, vital, outline };
}
