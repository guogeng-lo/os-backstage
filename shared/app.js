/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const STATIONS = {
  open: { lab: false },
  cpu: { ask: ['三個工作同時開始，', '誰該先做？'], part: 'pumpFar', lean: 'leanCpu', at: 'cpuTop', hint: 'CPU，一次做一個' },
  sync: { ask: ['明明加了兩次，', '為什麼結果只有1？'], part: ['pumpFar', 'ramFar'], lean: 'leanSync', at: 'ramTop', hint: '共用的計數器 0' },
  lock: {},
  page: { ask: ['多給一格記憶體，', '反而可能更慢？'], part: ['ramFar', 'ssdFar'], lean: 'leanPage', pose: 'labPage', at: 'ramTop', hint: '放滿了，要搬走誰？' },
  stream: { ask: ['影片又在轉圈圈，', '電腦是壞了嗎？'], part: null, lean: 'leanFilm', at: 'screen', hint: '影片又停住了', film: true }
};
const ASK = ['同時開啟好幾個程式，', '電腦怎麼知道該先做哪一個？'];
const SCREEN_JOBS = [{ id: 'P1', arrival: 0, burst: 24 }, { id: 'P2', arrival: 0, burst: 3 }, { id: 'P3', arrival: 0, burst: 3 }];
const SCREEN_STORY = simulateSchedule(SCREEN_JOBS, { algo: 'FCFS' });

const smoothstep = t => t * t * (3 - 2 * t);

const ROUTE = { intro: '打開主機', cpu: '開始第1站', sync: '接著看第2站', page: '接著看第3站', stream: '接著看第4站' };
const CALLED = { intro: '認識主機', open: '打開程式', cpu: '第1站', sync: '第2站', lock: '死結', page: '第3站', stream: '第4站' };
const LINE = Object.keys(CALLED);
const CHAPTERS = [
  { no: '0', station: 'intro', name: '認識主機', about: 'CPU、記憶體、SSD在哪裡' },
  { no: '0+', station: 'open', name: '打開程式', about: '行程、執行緒', more: true },
  { no: '1', station: 'cpu', name: '誰先執行', about: 'CPU排程' },
  { no: '1+', station: 'cpu', name: '輪不到', about: '飢餓、輪流做', more: true, extra: true },
  { no: '2', station: 'sync', name: '少算一次', about: '程序同步' },
  { no: '2+', station: 'lock', name: '互相等', about: '死結', more: true },
  { no: '3', station: 'page', name: '記憶體滿了', about: '頁面置換' },
  { no: '4', station: 'stream', name: '影片轉圈圈', about: '暫存區' }
];
const PARTS = 6;
const app = { lost: false, loaded: 0, wish: null, mode: 'home', station: null, camera: 'home', clock: 8, still: 0, patience: 2.5, pointing: null, done: {}, places: {}, from: {}, back: null, travel: false, spent: 0, scene: null };
let schedule = null;
const narrow = () => innerWidth / innerHeight < (innerWidth < (app.mode === 'home' ? 760 : 860) ? 1.4 : .9);
const short = () => !narrow() && innerHeight < 520;
const squat = () => short() && innerHeight <= 365;
const slim = () => short() && innerWidth < 760;
const squeezed = () => short() || innerWidth < 340 || (narrow() && innerHeight < 600);

function showScreen(time, stuck) {
  if (!app.scene) return;
  const at = Math.min(Math.floor(time), SCREEN_STORY.total);
  const step = SCREEN_STORY.steps[at];
  const progress = SCREEN_JOBS.map(job => (job.burst - step.left[job.id] + (step.running === job.id ? time - at : 0)) / job.burst);
  const status = SCREEN_JOBS.map((job, i) => (step.running === job.id && !(stuck && i > 0) ? 0 : progress[i] >= 1 ? 2 : 1));
  app.scene.setWork(progress, status);
}

function showPick(id, time) {
  if (!app.scene) return;
  const part = SCREEN_JOBS.map(job => (job.id === id ? Math.min(1, time / job.burst) : 0));
  app.scene.setWork(part, SCREEN_JOBS.map((job, i) => (job.id !== id || time <= 0 ? 1 : part[i] >= 1 ? 2 : 0)));
}

function setMode(mode, station) {
  app.mode = mode;
  app.station = station || null;
  document.body.dataset.mode = mode;
  document.body.dataset.station = station || '';
  $('#hero').inert = mode !== 'home';
  $('#guide').inert = mode !== 'guide';
  $('#desk').inert = mode !== 'lab';
  $('#brand span').textContent = mode === 'home' ? '作業系統互動模擬器' : '回首頁';
  paintNav();
  for (const button of all('#labs [data-lab]')) button.setAttribute('aria-current', button.dataset.lab === app.station);
  const ahead = Object.keys(ROUTE).find(name => !app.done[name]) || 'intro';
  for (const button of all('#stations [data-station]')) button.classList.toggle('here', button.dataset.station === ahead);
  $('#first').hidden = ahead !== 'intro' || Boolean(app.done.intro);
  $('#start').dataset.to = ahead;
  paintStart();
  for (const section of all('.lab-page')) section.hidden = section.dataset.page !== app.station;
  layout();
}

function paintNav() {
  const extra = Boolean(app.mode === 'guide' && guide.step && guide.step.extra);
  const here = app.mode === 'guide' ? CHAPTERS.find(item => item.station === app.station && Boolean(item.extra) === extra) : null;
  for (const button of all('[data-chapter]')) button.setAttribute('aria-current', Boolean(here) && button.dataset.chapter === here.no);
  if (here) $('#chapters .now').replaceChildren(el('i', {}, here.no), here.name);
  $('#chapters').setAttribute('aria-label', '全部章節' + (here ? '，現在在' + here.name : ''));
  for (const node of all('#map [data-done]')) node.hidden = !app.done[node.dataset.done];
  fitNav();
}
function buildNav() {
  const open = item => () => { $('#map').close(); openStation(item.station, { extra: Boolean(item.extra) }); };
  const title = item => '第' + item.no[0] + '站' + (item.more ? '的延伸' : '') + '：' + item.about;
  $('#steps').append(...CHAPTERS.map(item => el('button', { 'data-chapter': item.no, 'data-station': item.station, 'data-extra': Boolean(item.extra), class: item.more ? 'more' : null, title: item.no === '0' ? '打開主機：先認識電腦' : title(item), 'aria-label': item.no + '，' + item.name, onclick: open(item) }, el('i', {}, item.no), el('span', {}, item.name))));
  $('#map ol').append(...CHAPTERS.map(item => el('li', { class: item.more ? 'more' : null }, el('button', { 'data-chapter': item.no, onclick: open(item) }, el('i', {}, item.no), el('b', {}, item.name), el('span', {}, item.about), item.more ? el('em', {}, '延伸') : el('small', { 'data-done': item.station, hidden: true }, '看完了')))));
  $('#chapters').append(icon('down'));
  $('#chapters').addEventListener('click', () => { $('#map').showModal(); $('#chapters').setAttribute('aria-expanded', 'true'); const here = $('#map [aria-current=true]'); if (here) here.focus(); });
  $('#chapters').setAttribute('aria-expanded', 'false');
  $('#map').addEventListener('close', () => $('#chapters').setAttribute('aria-expanded', 'false'));
  $('#map').addEventListener('click', event => { if (event.target === $('#map')) $('#map').close(); });
}
function fitNav() {
  const header = $('header');
  header.classList.remove('tight');
  if (header.scrollWidth > header.clientWidth) header.classList.add('tight');
}

function paintStart() {
  const waiting = !app.scene && !app.lost;
  $('#start span').textContent = waiting ? '準備中' + (app.loaded ? app.loaded + '%' : '') : ROUTE[$('#start').dataset.to];
  $('#start').classList.toggle('waiting', waiting);
  if (app.mode === 'lab') $('#to-lab').replaceChildren(icon('chevron'), app.back ? '回到' + CALLED[app.back] : '看教學');
  else $('#to-lab').textContent = '自由實驗';
  $('#to-lab').hidden = (app.mode === 'lab' && !app.scene) || (app.mode === 'guide' && Boolean(STATIONS[app.station]) && STATIONS[app.station].lab === false);
}

function leaveGuide() {
  if (app.mode === 'guide' && guide.step) app.places[app.station] = { steps: guide.steps, index: guide.index, open: !guide.ended && !isLast(guide.steps, guide.index) };
  Object.assign(guide, { tweens: [], run: null, reel: null, busy: false, paused: false, step: null, dims: [], sortable: false, flag: null });
  $('#orders').hidden = $('#causes').hidden = $('#twins').hidden = true;
  if (!app.scene) return;
  label([]);
  app.scene.setParcels([]);
  app.scene.setFilm(null);
  app.scene.hover(null);
  tidy();
}

function goHome() {
  const away = app.mode === 'guide' && app.scene && guide.step;
  leaveGuide();
  app.camera = 'home';
  setMode('home');
  point(null);
  rest();
  app.clock = calm() ? 16 : 8;
  if (app.scene) {
    showScreen(app.clock);
    if (away) table.away(() => app.scene.showStage(false)); else app.scene.showStage(false);
    app.scene.go('home');
  }
  visit('');
}

const isLast = (steps, index) => index === steps.length - 1 || (!steps[index].extra && steps[index + 1].extra);
function resume(place) {
  if (!place.open) { openGuide(place.steps, place.index, true); return; }
  if (place.index === 0) { openGuide(place.steps); return; }
  openGuide(place.steps, place.index - 1, true);
  toStep(place.index);
}

function openStation(name, how = {}) {
  if (!app.scene) { if (app.lost) openLab(name); else app.wish = name; return; }
  const from = app.mode === 'guide' && guide.step ? app.station : null;
  leaveGuide();
  const place = app.places[name];
  const halfway = place && from !== name && place.index > 0 && place.steps.slice(place.index + 1).some(step => !step.extra);
  if (from && !how.back && LINE.indexOf(from) < LINE.indexOf(name)) app.from[name] = from;
  setMode('guide', name);
  point(null);
  visit('?station=' + name);
  const steps = () => ({ intro: introStory, open: openStory, cpu: cpuStory, sync: syncStory, lock: lockStory, page: pageStory, stream: streamStory })[name]();
  if (how.extra) { const list = place ? place.steps : steps(); openGuide(list, list.findIndex(step => step.extra)); }
  else if (place && (how.back || halfway)) resume(place);
  else openGuide(steps());
  layout();
}

function openLab(wanted) {
  const name = STATIONS[wanted] && STATIONS[wanted].lab !== false ? wanted : 'cpu';
  if (app.mode !== 'lab') app.back = app.mode === 'guide' && guide.step ? app.station : null;
  leaveGuide();
  setMode('lab', name);
  visit(location.search.includes('lab=' + name) ? location.search : '?lab=' + name);
  const lab = mountLab(name);
  if (name === 'cpu') schedule = lab;
  visit(lab.address());
}

function takeToLab(setup) {
  openLab('cpu');
  schedule.load(Object.assign({ jobs: CPU_JOBS.map(job => [job.arrival, job.burst]) }, setup));
}

function remember(query) {
  try { history.replaceState(history.state, '', location.pathname + query); } catch (error) { return; }
}
function visit(query) {
  if (app.travel) return;
  const now = { mode: app.mode, station: app.station };
  const old = history.state || { mode: 'home', station: null };
  if (now.mode === old.mode && now.station === old.station) { remember(query); return; }
  try { history.pushState(now, '', location.pathname + query); } catch (error) { return; }
}
function comeBack(event) {
  const spot = event.state || { mode: 'home' };
  if (spot.about) { showAbout(spot.about); return; }
  const same = $('#about').open && spot.mode === app.mode && (spot.station || null) === (app.station || null);
  hideAbout();
  if (same) return;
  app.travel = true;
  if (spot.mode === 'guide') openStation(spot.station, { back: true });
  else if (spot.mode === 'lab') openLab(spot.station);
  else goHome();
  app.travel = false;
}

function paintTag() {
  const tag = $('#tag');
  const show = app.scene && app.mode === 'guide' && !guide.labels.some(item => item.scene);
  const view = app.scene && app.scene.view;
  const part = show ? ['cpu', 'ram', 'ssd'].reduce((best, key) => (view[key] > view[best] ? key : best), 'cpu') : null;
  const strength = show ? view[part] : 0;
  tag.style.opacity = strength > .02 ? Math.min(1, strength * 1.4) : 0;
  if (strength <= .02) return;
  const [name, note] = { cpu: ['CPU', '中央處理器'], ram: ['RAM', '記憶體'], ssd: ['SSD', '固態硬碟'] }[part];
  if (tag.dataset.text !== name) { tag.dataset.text = name; tag.firstElementChild.replaceChildren(el('b', {}, name), note); }
  const at = app.scene.anchor(part + 'Top');
  const area = sceneArea();
  const half = tag.offsetWidth / 2 + 8;
  tag.style.transform = 'translate(' + clamp(at.x, area.x + half, area.x + area.w - half) + 'px,' + Math.max(area.y + 40, at.y) + 'px)';
}

function paintWait() {
  const show = Boolean(app.scene && app.mode === 'guide' && app.camera === 'screen' && !app.scene.moving && guide.watch >= 1);
  put($('#wait'), show, 'wait', '等了' + Math.floor(guide.watch) + '秒');
}

function point(name) {
  app.pointing = name;
  const lines = name ? STATIONS[name].ask : ASK;
  const ask = $('#ask');
  if (ask.dataset.of !== (name || 'home')) {
    ask.dataset.of = name || 'home';
    ask.replaceChildren(lines[0], el('br'), lines[1]);
    ask.classList.remove('fresh');
    void ask.offsetWidth;
    ask.classList.add('fresh');
  }
  if (!app.scene) return;
  app.scene.hover(name ? STATIONS[name].part : null);
  if (app.mode !== 'home') return;
  app.scene.setFilm(name && STATIONS[name].film ? { n: 2, part: 1, load: 2, wait: true } : null);
  const camera = name ? STATIONS[name].lean : 'home';
  if (app.camera !== camera) { app.camera = camera; app.scene.go(camera, 1.1); }
}

function paintHint() {
  const station = STATIONS[app.pointing];
  put($('#hint'), Boolean(station) && app.mode === 'home' && app.scene.arriving > .7, station && station.at, station && station.hint);
}

function stir() {
  app.still = 0;
  document.body.classList.remove('nudge');
}
function rest() {
  stir();
  app.patience = app.mode === 'home' ? 2.5 : 9;
}
function waitForUser(dt) {
  if (app.mode === 'lab' || (app.mode === 'guide' && guide.busy)) { if (app.still) stir(); return; }
  app.still += dt;
  if (app.still >= app.patience) { document.body.classList.add('nudge'); app.still = -2.7; app.patience = app.mode === 'home' ? 3 : 20; }
  else if (app.still >= -.1 && app.still < 1) document.body.classList.remove('nudge');
}

function sceneArea() {
  const w = innerWidth, h = innerHeight, small = narrow();
  const top = $('header').offsetHeight;
  if (app.mode === 'guide') { const low = Math.max($('#guide').offsetHeight, guide.room || 0) + (small ? 0 : short() ? 8 : 26); return { x: small ? 0 : w * .02, y: top, w: small ? w : w * .96, h: h - low - top, em: small ? 12.5 : parseFloat(getComputedStyle(document.body).fontSize) }; }
  const low = $('#foot').offsetHeight;
  if (small) { const from = $('#hero-text').offsetTop + $('#hero-text').offsetHeight; const drop = h < 700 ? 0 : h * .03; return { x: 0, y: from + drop, w: w, h: Math.max(140, h - from - low - 6 + drop) }; }
  if (short()) return { x: w * .4, y: top * .6, w: w * .59, h: h - low - top * .6 };
  const gap = document.body.classList.contains('bar') ? 0 : w / h < 1.7 ? .04 : .017;
  return { x: w * .375, y: top, w: w * .61, h: h - low - top - h * gap };
}

function layout() {
  document.body.classList.toggle('narrow', narrow() || (app.mode === 'lab' && innerWidth < 760));
  document.body.classList.toggle('short', short());
  document.body.classList.toggle('bar', narrow() || short() || innerWidth < 1240);
  document.body.classList.toggle('tiny', narrow() && innerHeight < 660);
  if (app.scene) { app.scene.setLayout(narrow() ? 'tall' : 'wide'); app.scene.setRegion(sceneArea(), app.scene.fresh); }
  if (app.mode === 'lab' && labs[app.station]) labs[app.station].layout();
  fitNav();
  fitOrders();
}

let before = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const began = performance.now();
  const ms = clamp(now - before, 0, 60);
  const passed = clamp(now - before, 0, 1000) / 1000;
  before = now;
  const dt = ms / 1000;
  const scene = app.scene;
  const reading = $('#about').open;
  if (app.mode === 'home' && scene && app.clock < SCREEN_STORY.total && !calm() && !reading) {
    app.clock = Math.min(SCREEN_STORY.total, app.clock + dt);
    showScreen(app.clock);
  }
  if (app.mode !== 'lab' && scene && !guide.paused && !reading) {
    const moved = runTweens(dt);
    const played = runClock(dt);
    if (runReel(dt) || played || moved) scene.wake();
  }
  if (!reading) waitForUser(passed);
  if (app.mode === 'lab' && labs[app.station] && !reading) labs[app.station].tick(ms);
  if (scene && app.mode !== 'lab' && scene.tick(guide.paused ? 0 : ms)) { paintTag(); paintWait(); paintHint(); paintPins(guide.paused ? 0 : ms); }
  app.spent = performance.now() - began;
}

function bind() {
  $('#start').addEventListener('click', () => openStation($('#start').dataset.to));
  $('#brand').addEventListener('click', goHome);
  $('#to-lab').addEventListener('click', () => (app.mode !== 'lab' ? openLab(app.station) : app.back ? openStation(app.back, { back: true }) : openStation(app.station)));
  for (const button of all('button[data-lab]')) button.addEventListener('click', () => openLab(button.dataset.lab));
  $('#prev').addEventListener('click', () => (guide.steps.length ? toStep(beside(-1), true) : goHome()));
  $('#hurry').addEventListener('click', skipMotion);
  $('#again').addEventListener('click', pressAgain);
  bindAbout();
  buildNav();
  $('#prev').append(icon('chevron'));
  $('#brand').prepend(icon('home'));
  $('#brand').setAttribute('aria-label', 'OS：幕後，回首頁');
  $('#sound').append(icon('mute'));
  $('#sound').addEventListener('click', toggleSound);
  $('#flag').addEventListener('pointerdown', event => { if (!guide.step.guessed) return; event.preventDefault(); $('#flag').focus({ preventScroll: true }); dragFlag(event, true); });
  $('#flag').addEventListener('keydown', event => { const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key]; if (!by || !guide.step.guessed) return; event.preventDefault(); event.stopPropagation(); setFlag(guide.flag + by); });
  for (const button of all('#stations [data-station]')) {
    button.addEventListener('click', () => openStation(button.dataset.station));
    button.addEventListener('pointerenter', () => point(button.dataset.station));
    button.addEventListener('pointerleave', () => point(null));
    button.addEventListener('focus', () => point(button.dataset.station));
    button.addEventListener('blur', () => point(null));
  }
  for (const type of ['pointerdown', 'keydown', 'wheel']) addEventListener(type, stir, { capture: true, passive: true });
  addEventListener('keydown', event => {
    if (event.target.closest('input, select, textarea, dialog')) return;
    if (event.key === 'Escape' && app.mode !== 'home') { goHome(); return; }
    if (app.mode === 'lab' && labs[app.station].key(event)) event.preventDefault();
    if (app.mode === 'guide' && guide.step && guide.step.touch && /^[ab]$/i.test(event.key)) guide.step.touch(event.key.toUpperCase());
    if (app.mode === 'guide' && guide.steps.length && event.key === 'ArrowLeft') toStep(Math.max(0, beside(-1)), true);
    if (app.mode === 'guide' && guide.steps.length && event.key === 'ArrowRight' && !guide.busy) { const main = $('#acts .main'); if (main) main.click(); }
  });
  addEventListener('popstate', comeBack);
  addEventListener('resize', () => {
    guide.turns += 1;
    $('#guide').style.minHeight = '';
    guide.room = 0;
    if (app.scene) app.scene.resize();
    layout();
    if (guide.step) fitGuide();
    if (app.scene) app.scene.setRegion(sceneArea(), true);
  });
  new ResizeObserver(() => layout()).observe($('#guide'));
}

function skipMotion() {
  guide.paused = false;
  const step = guide.step;
  for (let round = 0; round < 60 && guide.step === step && (guide.tweens.length || guide.run || guide.reel); round++) {
    for (const item of guide.tweens.splice(0)) { item.paint(item.to); if (item.done) item.done(); if (guide.step !== step) return; }
    if (guide.run) table.finish();
    if (guide.reel) runReel(99);
  }
  app.scene.go(app.camera, .01);
  app.scene.wake();
}

function warmLooks() {
  const pin = look => el('button', { class: 'pin on ' + look, 'data-turn': '1' }, jobIcon('film'), el('b', {}, '影片'), el('span', {}, '24秒'));
  const box = el('div', { id: 'warm', 'aria-hidden': 'true', inert: true },
    pin('sort'), pin('now'), ...['', 'hot', 'head', 'ask', 'a', 'b'].map(look => el('p', { class: 'plate on ' + look }, '計數器')),
    el('p', { class: 'dim mean on' }, '17'), el('button', { class: 'dim wait on' }, '等24秒'), el('p', { class: 'row-tag on' }, el('b', {}, '先來先做'), el('span', {}, '平均')),
    el('div', { id: 'acts' }, el('button', { class: 'main' }, '開始'), el('button', { class: 'choice' }, '影片'), el('button', { class: 'choice a' }, 'A'), el('button', { class: 'choice b', disabled: true }, 'B'), el('button', { class: 'quiet' }, '再試')),
    el('div', { class: 'warm-card' }));
  document.body.append(box);
  setTimeout(() => box.remove(), 200);
}

function addScript(address) {
  return new Promise((resolve, reject) => { document.head.append(el('script', { src: address, onload: resolve, onerror: reject })); });
}
async function fetchScene() {
  if (window.createScene) return;
  window.OS3D = [];
  const files = ['scene/scene.bundle.js', ...Array.from({ length: PARTS }, (_, i) => 'scene/assets/' + (i + 1) + '.js')];
  let done = 0;
  await Promise.all(files.map(file => addScript(file).then(() => { done++; app.loaded = Math.round(done / files.length * 100); paintStart(); })));
}
function assemble() {
  const box = { tex: {}, env: {} };
  for (const [name, text] of window.OS3D.flat()) {
    const [group, key] = name.split('.');
    if (key) box[group][key] = (box[group][key] || '') + text;
    else box[group] = name === 'meta' ? JSON.parse(text) : (box[group] || '') + text;
  }
  window.OS3D = null;
  return box;
}

async function begin() {
  bind();
  setMode('home');
  point(null);
  const query = new URLSearchParams(location.search);
  requestAnimationFrame(loop);
  if (STATIONS[query.get('lab')]) openLab(query.get('lab'));
  else if (STATIONS[query.get('station')] || query.get('station') === 'intro') app.wish = query.get('station');
  document.body.classList.add('shown');
  try {
    await Promise.all([fetchScene(), ...['400', '500', '600'].map(weight => document.fonts.load(weight + ' 20px "Backstage TC"', '電腦').catch(() => null))]);
    window.ASSETS = assemble();
    app.scene = await createScene($('#c'), window.ASSETS, {
      keep: query.has('shot'), ratio: Number(query.get('dpr')) || 0,
      onPick: name => {
        if (!name) return;
        if (app.mode === 'home') openStation(app.done.intro ? { ram: 'sync', ssd: 'page' }[name] || 'cpu' : 'intro');
        else if (app.mode === 'guide' && guide.step && guide.step.chosen) guide.step.chosen(name);
        else if (app.mode === 'guide' && guide.step && guide.step.pick && guide.step.pick.includes(name) && !guide.busy && $('#acts .main')) $('#acts .main').click();
      },
      onOver: over,
      onGrab: grab
    });
    app.scene.resize();
    layout();
    app.scene.setRegion(sceneArea(), true);
    if (calm()) app.clock = 16;
    showScreen(app.clock);
    app.scene.wake();
  } catch (error) {
    console.error(error);
    app.lost = true;
    $('#lost').hidden = false;
    $('#start').hidden = true;
  }
  window.ASSETS = null;
  paintStart();
  if (app.wish && app.mode === 'home') openStation(app.wish);
  app.wish = null;
  warmLooks();
  document.body.classList.add('ready');
  requestAnimationFrame(() => requestAnimationFrame(rest));
  if (query.has('perf') && app.scene) measure(performance.now(), Number(query.get('perf')) || 1);
  window.READY = true;
}

begin();
