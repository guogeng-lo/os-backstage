/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const guide = { paused: false, replay: null, steps: [], index: 0, step: null, tweens: [], run: null, reel: null, pins: {}, jobs: null, busy: false, over: null, sortable: false, flag: null, dims: [], labels: [], turns: 0 };

function planOf(result) {
  const seconds = {};
  for (const row of result.rows) seconds[row.id] = [];
  result.steps.forEach((step, time) => { if (step.running !== null) seconds[step.running].push(time); });
  return {
    result: result,
    seconds: seconds,
    total: result.total,
    at: time => { const step = result.steps[Math.min(Math.floor(time), result.total)]; return step ? step.running : null; },
    row: id => result.rows.find(row => row.id === id),
    start: id => seconds[id][0],
    waited: (id, time) => {
      let sum = 0;
      for (let t = 0; t < Math.min(time, result.total); t++) if (result.steps[t].queue.includes(id)) sum += Math.min(1, time - t);
      return sum;
    }
  };
}

function glide(from, to, seconds, paint, options = {}) {
  if (guide.jump || calm()) { paint(to); app.scene.wake(); if (options.done) options.done(); return; }
  guide.tweens.push({ from: from, to: to, t: -(options.delay || 0), d: seconds, paint: paint, curve: options.curve || smoothstep, done: options.done });
}
const later = (seconds, act) => glide(0, 1, .01, () => {}, { delay: seconds, done: act });
const steady = t => t;
function runTweens(dt) {
  if (guide.tweens.length === 0) return false;
  const finished = [];
  for (const item of guide.tweens) {
    item.t += dt;
    if (item.t < 0) continue;
    const part = Math.min(1, item.t / item.d);
    item.paint(item.from + (item.to - item.from) * item.curve(part));
    if (part >= 1) finished.push(item);
  }
  guide.tweens = guide.tweens.filter(item => !finished.includes(item));
  const step = guide.step;
  for (const item of finished) { if (guide.step !== step) break; if (item.done) item.done(); }
  return true;
}

const table = {
  get stage() { return app.scene.stage; },
  get state() { return app.scene.stage.state; },
  set(name, to, seconds, options) {
    const state = this.state;
    if (state[name] !== to) glide(state[name], to, seconds, value => { state[name] = value; }, options);
    else if (options && options.done) options.done();
  },
  bring(set, done) {
    const state = this.state;
    const rise = () => {
      state.set = set;
      if (set !== 'cpu') state.chip = 0;
      this.set('mat', 1, .6);
      this.set('sink', 0, .5, { done: done });
    };
    if (state.set === set) { rise(); return; }
    if (state.mat < .01) { state.sink = 0; rise(); return; }
    this.set('sink', 1, .35, { done: rise });
  },
  away(done) { this.set('mat', 0, .4, { done: done }); },
  jobs(jobs, order, shown) {
    const stage = this.stage;
    if (guide.jobs !== jobs) { guide.jobs = jobs; stage.setJobs(jobs); makePins(jobs); }
    stage.setOrder(order || jobs.map(job => job.id), guide.jump);
    for (const pile of stage.piles) { pile.drop = !shown || shown.includes(pile.job.id) ? 1 : 0; pile.born = 1; }
  },
  drop(id, delay) {
    const pile = this.stage.pileOf(id);
    glide(0, 1, .8, value => { pile.drop = value; }, { delay: delay, curve: steady, done: () => playSound('drop') });
  },
  back(done) {
    const state = this.state;
    if (!state.plan || state.time <= 0) { state.time = 0; if (done) done(); return; }
    state.back = { time: Math.min(state.time, state.plan.total + 2), e: 0 };
    state.time = 0;
    glide(0, 1, 1.1, value => { state.back.e = value; }, { curve: steady, done: () => { state.back = null; if (done) done(); } });
  },
  play(plan, pace, done) {
    this.state.plan = plan;
    this.state.time = 0;
    guide.run = { plan: plan, pace: pace, done: done };
    if (guide.jump || calm()) this.finish();
  },
  finish() {
    const run = guide.run;
    if (!run) return;
    guide.run = null;
    this.state.flow = 1;
    this.state.time = run.plan.total + 2;
    app.scene.wake();
    if (run.done) run.done();
  }
};

function runClock(dt) {
  const run = guide.run;
  if (!run) return false;
  const state = table.state;
  const speed = run.pace.find(item => state.time < item[0]) || run.pace[run.pace.length - 1];
  run.speed = run.speed === undefined ? speed[1] : run.speed + (speed[1] - run.speed) * (1 - Math.exp(-dt * 5));
  state.flow = run.speed;
  const second = Math.floor(state.time);
  state.time += dt * run.speed;
  if (Math.floor(state.time) > second) playSound('tick');
  if (state.time >= run.plan.total + 1.4) table.finish();
  return true;
}

const gear = () => table.stage.gear().state;
function tidy() {
  table.stage.settle(1);
  Object.assign(table.state, { lift: null, held: null, leap: null, back: null, flow: 1 });
}
const HOMEWARD = .95;
const SEEK = 'seek';
const backing = () => Boolean(guide.reel) && (guide.reel.home || guide.reel.to < gear().at);
function settleTo(change, done) {
  app.scene.wake();
  guide.reel = null;
  if (guide.jump || calm()) { change(); if (done) done(); return; }
  table.stage.keep();
  change();
  guide.reel = { to: gear().at, done: done, home: true, spent: 0 };
}
function rollTo(place, done, rate) {
  const state = gear();
  app.scene.wake();
  if (guide.jump || calm()) { guide.reel = null; state.at = place; if (done) done(); return; }
  const home = Math.abs(place - state.at) > 1.01 && (rate === SEEK || (place < state.at && !(rate <= 2)));
  if (rate === SEEK) rate = undefined;
  if (home) { settleTo(() => { state.at = place; }, done); return; }
  if (guide.reel && guide.reel.home) table.stage.settle(1);
  guide.reel = { to: place, done: done, rate: rate };
}
function runReel(dt) {
  const reel = guide.reel;
  if (!reel) return false;
  const state = gear();
  if (reel.home) {
    reel.spent += dt;
    table.stage.settle(Math.min(1, reel.spent / HOMEWARD));
    if (reel.spent >= HOMEWARD) { guide.reel = null; if (reel.done) reel.done(); }
    return true;
  }
  const left = reel.to - state.at;
  const speed = (reel.rate || (left > 0 ? .78 * Math.min(2, Math.max(1, left)) : 1.5 * Math.max(1, -left))) * (state.pace ? state.pace(state.at) : 1);
  const from = state.at;
  if (left > 0) cueSounds(state, from, Math.min(reel.to, from + dt * speed));
  if (Math.abs(left) <= dt * speed) {
    state.at = reel.to;
    guide.reel = null;
    if (reel.done) reel.done();
  } else state.at += Math.sign(left) * dt * speed;
  return true;
}

function cueSounds(state, from, to) {
  if (state.steps) {
    for (let k = Math.floor(from); k <= to && k < state.steps.length; k++) for (const [part, name] of state.steps[k].hit ? [[.5, 'tick']] : [[.95, 'drop'], ...(state.steps[k].evicted === null ? [] : [[.2, 'lift']])]) if (from < k + part && to >= k + part) playSound(name);
    return;
  }
  for (let k = Math.floor(from); k <= to && k < state.ops.length; k++) {
    const op = state.ops[k];
    const cues = op.cues || [[.95, op.op === 'STORE' ? '' : op.op === 'ADD' ? '' : 'drop'], [.5, op.op === 'ADD' ? 'flip' : ''], [.67, op.op === 'STORE' ? (op.lost ? 'cover' : 'drop') : ''], [.2, op.grab ? 'key' : '']];
    for (const [part, name] of cues) if (name && from < k + part && to >= k + part) playSound(name);
  }
}

function watch(hint) {
  tell(hint, '');
  $('#guide').classList.add('watching');
}
function rewinding(hint) {
  hold();
  watch(hint || '先回到一開始');
}
function lead(hint, act) {
  hold();
  watch(hint);
  later(calm() ? 0 : 1.1, act);
}
function tell(say, note) {
  $('#guide').classList.remove('watching');
  $('#say').textContent = say;
  $('#note').textContent = note || '';
  delete $('#note').dataset.brief;
  $('#talk').classList.remove('fresh');
  void $('#talk').offsetWidth;
  $('#talk').classList.add('fresh');
}
function offer(...buttons) {
  const list = buttons.filter(Boolean).map(item => item.node || el('button', { class: item.quiet ? 'quiet' : item.choice ? 'choice' + (item.tab ? ' tab' : '') + (item.on ? ' on' : '') : 'main', 'aria-pressed': item.on === undefined ? null : String(Boolean(item.on)), disabled: Boolean(item.off), onclick: item.act, 'aria-expanded': item.open === undefined ? null : String(item.open) }, item.icon ? icon(item.icon) : null, item.text, item.open === undefined ? null : icon('down')));
  $('#acts').replaceChildren(...list);
  app.scene.wake();
  if (buttons.some(item => item && item.next)) guide.ended = true;
  $('#hurry').hidden = !guide.busy || guide.asking;
  paintAgain();
  fitGuide();
  const first = $('#acts .main') || $('#acts .choice:not([disabled])');
  if (first && document.activeElement !== $('#flag')) first.focus({ preventScroll: true });
}
function fitGuide() {
  const card = $('#guide'), count = $('#acts').childElementCount, least = card.style.minHeight;
  const high = under => {
    card.classList.toggle('stack', under);
    card.classList.remove('full');
    if (under && short()) card.classList.toggle('full', $('#acts').lastChild.offsetTop > $('#acts').firstChild.offsetTop + 20);
    return card.offsetHeight;
  };
  if (count > 2 || !count || narrow()) { high(count > 2); return; }
  card.style.minHeight = '';
  high(false);
  const wide = ($('#acts').offsetWidth + $('#tools').offsetWidth) / card.offsetWidth;
  if (guide.busy) high(wide > (slim() ? .42 : .6));
  else { const beside = high(false); high(high(true) < beside - (short() ? 2 : 10) || (slim() && wide > .42)); }
  card.style.minHeight = least;
}
function paintAgain() {
  const node = $('#again');
  const mode = !guide.step ? '' : guide.busy ? (guide.paused ? '繼續' : '暫停') : guide.replay ? '重播' : '';
  node.hidden = !mode;
  if (mode) node.replaceChildren(icon({ 繼續: 'play', 暫停: 'pause', 重播: 'restart' }[mode]), mode);
}
function pressAgain() {
  if (guide.busy) { guide.paused = !guide.paused; paintAgain(); return; }
  if (guide.replay) guide.replay();
}
function keepCard() {
  const node = $('#guide');
  if (guide.steps.steady) node.style.minHeight = Math.max(node.offsetHeight, parseFloat(node.style.minHeight) || 0) + 'px';
}
function hold() { keepCard(); $('#talk').style.minHeight = ''; guide.busy = true; guide.paused = false; guide.asking = false; guide.replay = null; offer(); }
function free(...buttons) { guide.busy = guide.asking = false; offer(...buttons); rest(); }
const next = text => ({ text: text, act: () => toStep(beside(1)), next: true });

function beside(by) {
  let index = guide.index + by;
  while (guide.steps[index] && guide.steps[index].skip && guide.steps[index].skip()) index += by;
  return index;
}
function aim(camera, travel) {
  if (!guide.jump && app.camera === camera) return;
  app.camera = camera;
  app.scene.go(camera, guide.jump ? .01 : travel);
}
function toStep(index, jump) {
  const from = app.places[app.from[app.station]] ? app.from[app.station] : null;
  if (index < 0) { if (from) openStation(from, { back: true }); else goHome(); return; }
  if (index >= guide.steps.length) return;
  guide.index = index;
  guide.step = guide.steps[index];
  $('#talk').style.minHeight = $('#guide').style.minHeight = '';
  guide.room = 0;
  Object.assign(guide, { tweens: [], run: null, reel: null, busy: false, paused: false, ended: false, replay: null, jump: Boolean(jump), status: null, sortable: false, flag: null, unset: false, dims: [], labels: [], stress: null, watch: 0, mark: null, trace: null, bare: false });
  tidy();
  $('#orders').hidden = $('#causes').hidden = $('#twins').hidden = true;
  if (app.scene.setParcels) app.scene.setParcels([]);
  app.scene.setFilm(null);
  app.scene.hover(null);
  const step = guide.step;
  paintNav();
  const back = index ? '上一步' : from ? '回到' + CALLED[from] : '回首頁';
  $('#prev').title = back;
  $('#prev').setAttribute('aria-label', back);
  aim(step.camera, step.travel);
  step.enter();
  guide.jump = false;
  const page = item => !item.same;
  const main = guide.steps.filter(item => page(item) && !item.extra).length;
  const here = guide.steps.slice(0, index + 1).filter(page).length;
  $('#count').textContent = step.extra ? '延伸' + (here - main) + '／' + guide.steps.filter(item => item.extra).length : here + '／' + main;
  app.scene.wake();
}

function openGuide(steps, index = 0, jump = false) {
  guide.steps = steps;
  app.scene.showStage(true);
  toStep(index, jump);
}

function reorder(ids) {
  if (ids.join() === table.state.order.join()) return;
  table.stage.setOrder(ids);
  if (guide.step.sorted) guide.step.sorted(ids);
  app.scene.wake();
}
function shift(id, by) {
  const ids = table.state.order.slice();
  const from = ids.indexOf(id);
  const to = clamp(from + by, 0, ids.length - 1);
  ids.splice(from, 1);
  ids.splice(to, 0, id);
  if (from !== to) { table.state.leap = id; playSound('lift'); later(.34, () => { if (table.state.leap === id) table.state.leap = null; playSound('drop'); }); }
  reorder(ids);
}
function follow(event, move, end) {
  const stop = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop); end(); };
  addEventListener('pointermove', move);
  addEventListener('pointerup', stop);
  addEventListener('pointercancel', stop);
}
function carry(id, event) {
  const pile = table.stage.pileOf(id);
  const first = app.scene.deskPoint(event);
  const offset = first ? first.u - pile.u : 0;
  const reach = table.stage.layout.mat.w / 2 - 1.5;
  let moved = false;
  document.body.classList.add('carrying');
  table.state.held = id;
  playSound('lift');
  app.scene.wake();
  follow(event, at => {
    if (!moved && Math.hypot(at.clientX - event.clientX, at.clientY - event.clientY) < 6) return;
    moved = true;
    const spot = app.scene.deskPoint(at);
    if (!spot) return;
    const u = clamp(spot.u - offset, -reach, reach);
    reorder(table.stage.orderAt(id, u));
    pile.goal = u;
    app.scene.wake();
  }, () => {
    document.body.classList.remove('carrying');
    table.state.held = null;
    if (!moved) shift(id, -1); else playSound('drop');
    table.stage.setOrder(table.state.order);
    app.scene.wake();
  });
}
function feed(event) {
  const { state, stage } = table;
  const pile = stage.pileOf(state.hand.id);
  const home = { u: pile.u, v: stage.layout.line.v };
  let moved = false;
  state.grip = app.scene.deskPoint(event);
  document.body.classList.add('carrying');
  playSound('lift');
  app.scene.wake();
  const slip = (to, seconds, done) => {
    const from = Object.assign({}, state.grip);
    glide(0, 1, seconds, part => { state.grip = { u: from.u + (to.u - from.u) * part, v: from.v + (to.v - from.v) * part }; }, { done: () => { state.grip = null; done(); } });
  };
  follow(event, at => {
    const spot = app.scene.deskPoint(at);
    if (!spot) return;
    if (Math.hypot(at.clientX - event.clientX, at.clientY - event.clientY) > 6) moved = true;
    state.grip = spot;
    app.scene.wake();
  }, () => {
    document.body.classList.remove('carrying');
    if (!moved) { state.grip = null; guide.step.work(); return; }
    if (stage.overChip(state.grip)) slip(stage.layout.chip, .14, () => guide.step.work(.3)); else slip(home, .3, () => playSound('drop'));
    app.scene.wake();
  });
}
function dragFlag(event, held) {
  const span = table.stage.layout.span;
  const rulers = [];
  for (let from = 0; from < 30; from += span) rulers.push([from, app.scene.anchor('@foot' + from), app.scene.anchor('@foot' + (from + span - 1))]);
  const foot = app.scene.anchor('@foot' + guide.flag);
  const dx = held ? event.clientX - foot.x : 0;
  const dy = held ? event.clientY - foot.y : 0;
  const move = at => {
    const x = at.clientX - dx;
    const y = at.clientY - dy;
    const [from, a, b] = rulers.reduce((best, item) => (Math.abs(item[1].y - y) < Math.abs(best[1].y - y) ? item : best));
    setFlag(from + clamp((x - a.x) / (b.x - a.x) * (span - 1), 0, span));
  };
  if (!held) move(event);
  follow(event, move, () => {});
}
function setFlag(second) {
  guide.flag = clamp(Math.round(second), 0, 30);
  if (guide.step.guessed) guide.step.guessed(guide.flag);
  app.scene.wake();
}
const canGuess = spot => guide.flag !== null && Boolean(guide.step.guessed) && table.stage.secondAt(spot) !== null;
function grab(id, spot, event) {
  if (guide.step && guide.step.touch && id) { guide.step.touch(id); return true; }
  if (guide.sortable && id) { carry(id, event); return true; }
  if (guide.step && guide.step.work && !guide.busy && table.state.hand && id === table.state.hand.id && table.state.hand.done < 3) { feed(event); return true; }
  if (table.state.set === 'cpu' && canGuess(spot)) { dragFlag(event); return true; }
  return false;
}
function over(id, spot, event) {
  if (!guide.step) return;
  if (guide.step.pick || guide.step.chosen) { const part = event && !guide.busy ? app.scene.pick(event) : null; $('#c').style.cursor = part && (guide.step.pick || ['cpu', 'ram', 'ssd']).includes(part) && !guide.step.found ? 'pointer' : ''; return; }
  if (guide.step.hover) { $('#c').style.cursor = guide.step.hover(id) ? 'pointer' : ''; return; }
  const wanted = guide.sortable && id ? id : null;
  const hand = table.state.hand;
  const hot = wanted || (guide.step.work && !guide.busy && hand && hand.id === id && hand.done < 3) || (table.state.set === 'cpu' && spot && canGuess(spot));
  $('#c').style.cursor = hot ? 'grab' : '';
  if (guide.over === wanted) return;
  guide.over = wanted;
  table.state.lift = wanted;
  app.scene.wake();
}

function makePins(jobs) {
  const box = $('#pins');
  for (const id in guide.pins) guide.pins[id].remove();
  guide.pins = {};
  box.classList.toggle('crowd', jobs.length > 3);
  for (const job of jobs) {
    const pin = el('button', { class: 'pin', 'data-id': job.id,
      onpointerdown: event => { if (guide.sortable) { event.preventDefault(); carry(job.id, event); } },
      onkeydown: event => { if (!guide.sortable || !['ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(event.key)) return; event.preventDefault(); event.stopPropagation(); shift(job.id, event.key === 'ArrowRight' ? 1 : -1); },
      onpointerenter: () => over(job.id), onpointerleave: () => over(null) }, jobIcon(job.kind), el('b', {}, job.name), el('span'));
    guide.pins[job.id] = pin;
    box.append(pin);
  }
}
function apart(items, room, low, high) {
  const groups = [];
  let used = 0;
  items.forEach((item, i) => {
    if (i) used += items[i - 1].half + item.half + room;
    item.used = used;
    let group = { at: item.at - used, list: [item] };
    while (groups.length && groups[groups.length - 1].at > group.at) {
      const left = groups.pop();
      const list = left.list.concat(group.list);
      group = { at: (left.at * left.list.length + group.at * group.list.length) / list.length, list: list };
    }
    groups.push(group);
  });
  const first = low + items[0].half;
  const last = Math.max(first, high - items[items.length - 1].half - used);
  for (const group of groups) for (const item of group.list) item.to = clamp(group.at, first, last) + item.used;
}
function spreadPins(ms) {
  const items = table.state.order.map(id => guide.pins[id]).filter(pin => pin && pin.classList.contains('on')).map(pin => ({ pin: pin, half: pin.offsetWidth / 2, at: app.scene.anchor('@seat' + pin.dataset.id).x }));
  if (items.length === 0) return;
  apart(items, 6, 6, innerWidth - 6);
  const slide = ms > 0 && !calm() && items.every(item => item.pin.shift !== null) && table.state.order.some(id => { const pile = table.stage.pileOf(id); return Math.abs(pile.goal - pile.u) > .02; });
  for (const { pin, at, to } of items) {
    pin.shift = slide ? pin.shift + (to - at - pin.shift) * (1 - Math.exp(-ms / 1000 * 8)) : to - at;
    hang(pin, '@' + pin.dataset.id, pin.shift);
  }
}
function hang(node, name, shift = 0) {
  const at = app.scene.anchor(name);
  at.x += shift;
  const half = node.offsetWidth / 2 + 6;
  const count = short() && node.classList.contains('count');
  if (count && at.x < node.offsetWidth + 2) at.y -= node.offsetHeight;
  const lean = node.classList.contains('start') ? 0 : count ? node.offsetWidth - 4 : short() && node.classList.contains('flank') ? (node.classList.contains('d') ? node.offsetWidth : 0) : node.classList.contains('left') ? 1.2 * parseFloat(getComputedStyle(node).fontSize) : node.classList.contains('side') && (!narrow() || node.classList.contains('beside')) ? 0 : half - 6;
  const x = clamp(at.x, lean + 6, innerWidth - half * 2 + 6 + lean);
  const roof = (node.classList.contains('plate') && !node.classList.contains('side')) || node.id === 'chip-name' || node.id === 'photo-name' ? $('header').offsetHeight + node.offsetHeight + 6 : 0;
  node.style.transform = 'translate(' + x + 'px,' + Math.max(roof, at.y) + 'px)';
}
function put(node, visible, name, text) {
  node.classList.toggle('on', Boolean(visible));
  if (!visible) return;
  if (text !== undefined && node.textContent !== text) node.textContent = text;
  hang(node, name);
}
function statusOf(job) {
  const state = table.state;
  if (guide.status) return guide.status(job);
  if (state.hand) return state.hand.done === job.burst ? '做完了' : state.hand.t > 0 ? '正在做' : '剩' + (job.burst - state.hand.done) + '秒';
  if (!state.plan || state.time <= 0) return job.burst + '秒';
  const time = Math.min(state.time, state.plan.total);
  const row = state.plan.row(job.id);
  if (time >= row.finish) return '等了' + row.waiting + '秒';
  if (state.plan.at(time) === job.id) return '正在做';
  return '等了' + Math.floor(state.plan.waited(job.id, time)) + '秒';
}
const DESK = ['near', 'table', 'rows', 'count', 'keys', 'pair', 'page', 'film', 'flow', 'open', 'inside', 'turns'];
function paintPins(ms = 0) {
  if (!app.scene) return;
  const state = table.state;
  const settled = app.mode === 'guide' && Boolean(guide.step) && (!app.scene.moving || app.scene.arriving > .8);
  const showing = settled && DESK.includes(app.camera) && state.sink < .04 && state.mat > .96;
  const cpu = showing && state.set === 'cpu';
  for (const job of guide.jobs || []) {
    const pin = guide.pins[job.id];
    const pile = table.stage.pileOf(job.id);
    const visible = cpu && !guide.bare && state.rows.length === 0 && pile.drop > .9 && pile.born > .9;
    pin.classList.toggle('on', visible);
    if (!visible) { pin.shift = null; continue; }
    const text = statusOf(job);
    if (pin.lastChild.textContent !== text) pin.lastChild.textContent = text;
    const working = Boolean(state.plan) && !guide.sortable && state.time > 0 && state.time < state.plan.total && state.plan.at(state.time) === job.id;
    pin.classList.toggle('now', guide.stress === job.id || working);
    pin.classList.toggle('sort', guide.sortable);
    pin.tabIndex = guide.sortable ? 0 : -1;
    pin.dataset.turn = guide.sortable ? state.order.indexOf(job.id) + 1 : '';
  }
  spreadPins(ms);
  put($('#chip-name'), cpu && state.aside < .1 && state.chip > .95, '@chip');
  put($('#photo-name'), cpu && state.photo > .95 && state.photoGone < .05, '@photo', state.hand || state.done ? (squat() ? '圖片' : '圖片好了') + Math.round(state.done / 3 * 100) + '%' : '圖片');
  const running = cpu && !guide.bare && state.plan && !state.rows.length && state.time > 0 && !guide.sortable;
  const time = running ? Math.min(state.time, state.plan.total) : 0;
  const counting = cpu && state.hand;
  const done = counting ? state.hand.done : 0;
  put($('#hand'), running || (counting && done > 0), '@tick' + (guide.mark ? guide.mark.at : running ? time : done), guide.mark ? guide.mark.text : '第' + Math.floor(running ? time : done) + '秒');
  const flag = $('#flag');
  put(flag, cpu && guide.flag !== null, '@tick' + guide.flag, guide.unset ? '拖我猜時間' : '你猜第' + guide.flag + '秒');
  if (cpu && guide.flag !== null) {
    const [top, foot] = ['@tick', '@foot'].map(name => app.scene.anchor(name + guide.flag));
    const half = flag.offsetWidth / 2 + 6;
    const x = clamp(foot.x, half, innerWidth - half);
    flag.style.setProperty('--stem', foot.y - top.y + 'px');
    flag.style.setProperty('--lean', foot.x - x + 'px');
    flag.style.transform = 'translate(' + x + 'px,' + top.y + 'px)';
  }
  flag.classList.toggle('unset', Boolean(guide.unset));
  flag.classList.toggle('still', !guide.step || !guide.step.guessed);
  flag.setAttribute('aria-valuenow', guide.flag || 0);
  flag.setAttribute('aria-valuetext', guide.unset ? '還沒有猜' : '第' + guide.flag + '秒');
  all('.row-tag').forEach((tag, i) => {
    const ready = cpu && state.rows.length > i && state.spread > .85;
    tag.classList.toggle('on', Boolean(ready));
    if (ready) { const at = app.scene.anchor('@row' + i); tag.style.transform = 'translate(' + clamp(at.x, 4, Math.max(4, innerWidth - tag.offsetWidth - 4)) + 'px,' + at.y + 'px)'; }
  });
  paintLabels(showing, settled);
  paintDims(settled, showing);
}

function label(list) {
  all('.plate').forEach(node => node.remove());
  guide.labels = tagged(list);
  app.scene.wake();
}
function tagged(list) {
  const items = list.map(item => Object.assign({ node: el(item.act ? 'button' : 'p', Object.assign({ class: 'plate ' + (item.look || ''), onclick: item.act, onpointerenter: item.enter, onpointerleave: item.leave }, item.props)) }, item));
  $('#pins').append(...items.map(item => item.node));
  return items;
}
function paintLabels(showing, settled) {
  if (guide.labels.length === 0) { all('.plate').forEach(node => node.remove()); return; }
  for (const item of guide.labels) {
    const visible = (item.scene ? settled : showing) && !(guide.reel && guide.reel.home) && (!item.when || item.when());
    const back = backing();
    const cue = item.cue && !back && (guide.busy || guide.step.open) ? item.cue() : null;
    const hot = Boolean(cue && cue.hot);
    if (item.glow) item.node.classList.toggle('hot', Boolean(visible && item.glow()));
    if (item.node.dataset.said !== (hot ? cue.text : '')) { item.node.dataset.said = hot ? cue.text : ''; item.node.classList.remove('cue'); void item.node.offsetWidth; item.node.classList.toggle('cue', hot); }
    if (visible) put(item.node, true, typeof item.at === 'function' ? item.at() : item.at, cue ? cue.text : typeof item.text === 'function' ? item.text() : item.text);
    else item.node.classList.remove('on');
  }
  yieldLabels();
}
function yieldLabels() {
  const things = app.scene.stage.vital(app.scene.project);
  const kept = [];
  const rank = node => (node.classList.contains('cue') ? 0 : node.classList.contains('hot') ? 1 : 2);
  const list = guide.labels.map(item => item.node).filter(node => node.classList.contains('on') && !node.classList.contains('key') && !(node.classList.contains('tip') && (narrow() || short()) && document.activeElement !== node));
  for (const node of list.sort((one, two) => rank(one) - rank(two))) {
    if (node.classList.contains('ask')) {
      node.style.top = '';
      let box = node.getBoundingClientRect(), down = 0;
      for (const b of kept) if (box.left < b.right + 4 && b.left < box.right + 4 && box.top + down < b.bottom + 4 && b.top < box.bottom + down + 4) down = b.bottom + 6 - box.top;
      if (down) { node.style.top = down + 'px'; box = node.getBoundingClientRect(); }
      kept.push(box);
      continue;
    }
    const a = node.getBoundingClientRect();
    const limit = node.classList.contains('aside') ? 0 : .04;
    const over = (b, share) => {
      const wide = Math.min(a.right, b.right) - Math.max(a.left, b.left), high = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      return wide > 0 && high > 0 && wide * high > share * (b.right - b.left) * (b.bottom - b.top);
    };
    let covers = things.some(b => over(b, limit)) || kept.some(b => over(b, .02));
    if (covers) node.clear = null;
    else if (limit === 0 && node.shown === node.textContent && !guide.paused && (guide.reel || guide.tweens.length)) {
      if (!node.clear) node.clear = before;
      if (before - node.clear < 300) { covers = true; app.scene.wake(); }
    }
    node.classList.toggle('aside', covers);
    if (!covers) { kept.push(a); node.shown = node.textContent; }
  }
}

function paintShade(item) {
  const box = $('#shade');
  if (!item) { if (box.dataset.drawn) { box.dataset.drawn = ''; box.replaceChildren(); } return; }
  const spots = item.holes().map(shape => {
    const xs = shape.map(p => p.x), ys = shape.map(p => p.y), left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), low = Math.max(...ys);
    return [(left + right) / 2, (top + low) / 2, (right - left) * .92 + 14, (low - top) * 1.02 + 14].map(value => Math.round(value));
  });
  const mark = spots.join('|');
  if (box.dataset.drawn !== mark) {
    box.dataset.drawn = mark;
    box.replaceChildren(
      svg('defs', {}, svg('radialGradient', { id: 'soft' }, svg('stop', { offset: '.6', 'stop-color': '#000' }), svg('stop', { offset: '1', 'stop-color': '#000', 'stop-opacity': '0' })),
        svg('mask', { id: 'lit' }, svg('rect', { width: '100%', height: '100%', fill: '#fff' }), ...spots.map(([x, y, rx, ry]) => svg('ellipse', { cx: x, cy: y, rx: rx, ry: ry, fill: 'url(#soft)' })))),
      svg('rect', { width: '100%', height: '100%', fill: '#10141a', mask: 'url(#lit)' }));
  }
  box.style.opacity = item.amount();
}

function paintDims(settled, showing) {
  const box = $('#dims');
  const shade = showing ? guide.dims.find(item => item.kind === 'shade' && item.amount() > .004) : null;
  paintShade(shade);
  const list = guide.dims.filter(item => item.kind !== 'shade' && (item.kind === 'frame' ? settled : showing));
  const lines = [], waits = [];
  all('.dim').forEach(node => { if (!list.some(item => item.node === node)) node.remove(); });
  for (const item of list) {
    if (item.points) {
      for (const shape of item.points()) lines.push(svg('polygon', { points: shape.map(p => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' '), class: 'focus', style: 'opacity:' + (item.grown === undefined ? 1 : item.grown) }));
      continue;
    }
    if (!item.node) {
      item.node = el(item.act ? 'button' : 'p', { class: 'dim ' + item.kind, onclick: item.act, onpointerenter: item.enter, onpointerleave: item.leave, onfocus: item.enter, onblur: item.leave });
      $('#pins').append(item.node);
    }
    const [a, b] = (typeof item.line === 'function' ? item.line() : item.line).map(name => app.scene.anchor('@' + name));
    const end = { x: a.x + (b.x - a.x) * item.grown, y: a.y + (b.y - a.y) * item.grown };
    if (item.kind === 'wait') {
      if (item.grown > .02 && end.x - a.x > 2) lines.push(svg('path', { d: 'M' + a.x + ' ' + a.y + 'H' + end.x, class: 'wait-bar ' + item.job + (guide.trace === item.id ? ' hot' : '') }));
      lines.push(svg('path', { d: 'M' + a.x + ' ' + (a.y - 11) + 'v22', class: 'wait-zero' }));
    } else lines.push(svg('line', { x1: a.x, y1: a.y, x2: end.x, y2: end.y, class: 'cut' }));
    item.node.classList.toggle('on', item.grown > .6);
    const text = typeof item.text === 'function' ? item.text() : item.text;
    if (item.node.textContent !== text) item.node.textContent = text;
    const wide = item.node.offsetWidth;
    if (item.kind === 'wait') { waits.push({ node: item.node, x: Math.min(end.x + 10, innerWidth - wide - 6), half: item.node.offsetHeight / 2, at: end.y }); continue; }
    const at = { x: clamp(a.x, wide / 2 + 6, innerWidth - wide / 2 - 6), y: a.y };
    item.node.style.transform = 'translate(' + at.x + 'px,' + at.y + 'px)';
  }
  if (waits.length) apart(waits.sort((one, two) => one.at - two.at), 2, 0, innerHeight);
  for (const item of waits) item.node.style.transform = 'translate(' + item.x + 'px,' + item.to + 'px)';
  box.replaceChildren(...lines);
}
function rowTags(list) {
  all('.row-tag').forEach(tag => tag.remove());
  $('#pins').append(...list.map(item => el('p', { class: 'row-tag' }, el('b', {}, item.name), item.term ? el('small', {}, item.term) : null, ...item.facts.map(fact => el('span', {}, fact)))));
}
