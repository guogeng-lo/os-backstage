/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const SYNC_RULES = [
  { key: 'none', plain: '沒有鎖', term: '', rule: '誰都可以隨時碰計數器。' },
  { key: 'mutex', plain: '三步都要先拿鎖', term: 'Mutex', rule: '讀取前先拿鎖，寫回後才還。鎖只有一把，沒拿到的要排隊等。真的Mutex也有不排隊、一直回頭檢查的做法，叫忙碌等待（Busy Waiting）。' },
  { key: 'load', plain: '只有讀取要拿鎖', term: '', rule: '讀完就把鎖還了，加1和寫回沒有人管。' },
  { key: 'store', plain: '只有寫回要拿鎖', term: '', rule: '寫回的時候沒有人插隊，讀取沒有人管。' }
];
const SYNC_PLANS = [
  { key: 'turns', plain: '輪流，一人做一步' },
  { key: 'whole', plain: '一個做完再換下一個' },
  { key: 'random', plain: '隨機' }
];
const OPERATIONS = { LOAD: '讀取', ADD: '加1', STORE: '寫回', LOCK: '拿鎖', UNLOCK: '還鎖' };
const threadName = id => 'ABCD'[id - 1];

function mountSync(root) {
  const state = Object.assign({ threads: 2, loops: 1, mode: 'none', order: [], at: 0, playing: false, speed: 1, hold: 0 }, fromAddress() || {});
  let steps = [];

  function fromAddress() {
    const query = new URLSearchParams(location.search);
    if (query.has('lab') ? query.get('lab') !== 'sync' : !query.has('order') && !query.has('mode')) return null;
    const setup = { mode: query.get('mode') || 'none', threads: Number(query.get('n')) || 2, loops: Number(query.get('loops')) || 1 };
    if (checkSync(setup).length || setup.loops > 5) return null;
    const order = (query.get('order') || '').split('').map(Number);
    return Object.assign(setup, { order: replaySync(setup, order).error === null ? order : [] });
  }
  const options = () => ({ mode: state.mode, threads: state.threads, loops: state.loops });
  function address() { return '?lab=sync&mode=' + state.mode + '&n=' + state.threads + '&loops=' + state.loops + (state.order.length ? '&order=' + state.order.join('') : ''); }

  const threads = stepper('幾個執行緒', () => state.threads, value => change({ threads: value }), 2, 4);
  const loops = stepper('每個要加幾次', () => state.loops, value => change({ loops: value }), 1, 5);
  const rules = choices('有沒有鎖', SYNC_RULES, mode => change({ mode: mode }));
  const bench = el('div', { class: 'bench' },
    section(1, '誰來加', null, threads.node, loops.node),
    section(2, '有沒有鎖', null, rules),
    section(3, '誰先做', null, el('p', { class: 'hint' }, '自己點右邊的執行緒，一次做一步。不想點也可以直接排好：'), el('div', { class: 'plans' }, SYNC_PLANS.map(plan => el('button', { class: 'small', onclick: () => arrange(plan.key) }, plan.plain)))));
  const fold = foldBench(root, bench);

  const sayTitle = el('b');
  const sayWhy = el('span');
  const say = el('div', { class: 'say', 'aria-live': 'polite' }, sayTitle, sayWhy);
  const shared = el('div', { class: 'shared' }, el('span', {}, '計數器，大家共用'), el('b'), el('p'));
  const cards = el('div', { class: 'threads' });
  const history = el('div', { class: 'history', tabindex: 0, role: 'group', 'aria-label': '每一步的紀錄' });
  const sum = el('div', { class: 'sum' });
  const reset = el('button', { class: 'small', onclick: () => change({}) }, '重來');
  const bar = playbar({ toggle: toggle, move: move, speed: value => { state.speed = value; } }, reset);
  root.append(el('div', { class: 'show' }, say, el('div', { class: 'share' }, shared, cards), sum, history, bar.node));

  const goal = () => state.threads * state.loops;
  const now = () => steps[state.at].state;
  const done = () => isSyncDone(now());

  function change(setup) {
    Object.assign(state, { order: [], at: 0, playing: false, hold: 0 }, setup);
    refresh();
  }
  function load(setup) { change(setup); }
  function refresh() {
    steps = replaySync(options(), state.order).steps;
    state.at = clamp(state.at, 0, steps.length - 1);
    threads.show();
    loops.show();
    markChoice(rules, state.mode);
    fold.say(state.threads + '個執行緒，' + SYNC_RULES.find(item => item.key === state.mode).plain);
    buildCards();
    buildHistory();
    saveAddress(address());
    layout();
  }
  function arrange(kind, from = 0) {
    const order = state.order.slice(0, from);
    let point = replaySync(options(), order).steps[from].state;
    let last = 0;
    while (!isSyncDone(point)) {
      const can = point.threads.filter(thread => canStepSync(point, thread.id)).map(thread => thread.id);
      let id = can[0];
      if (kind === 'turns') id = can.find(item => item > last) || can[0];
      if (kind === 'whole') id = can.includes(last) ? last : can[0];
      if (kind === 'random') id = can[Math.floor(Math.random() * can.length)];
      order.push(id);
      last = id;
      point = stepSync(point, id).state;
    }
    Object.assign(state, { order: order, at: from, playing: true, hold: 500 });
    if (root.classList.contains('open')) fold.open(false);
    refresh();
  }
  function again(mode) {
    const wish = state.order.slice();
    state.mode = mode;
    const order = [];
    let point = createSync(options());
    while (!isSyncDone(point)) {
      const can = id => canStepSync(point, id);
      let index = wish.findIndex(can);
      const id = index >= 0 ? wish.splice(index, 1)[0] : point.threads.find(thread => can(thread.id)).id;
      order.push(id);
      point = stepSync(point, id).state;
    }
    Object.assign(state, { order: order, at: 0, playing: true, hold: 700 });
    refresh();
  }

  let cardNodes = [];
  function buildCards() {
    const program = createSync(options()).program;
    cardNodes = Array.from({ length: state.threads }, (_, k) => {
      const id = k + 1;
      const value = el('b');
      const button = el('button', { onclick: () => press(id) });
      const list = el('ol', {}, program.map(operation => el('li', {}, OPERATIONS[operation], el('small', {}, operation))));
      const node = el('div', { class: 'thread t' + id }, el('h3', {}, '執行緒' + threadName(id)), el('p', { class: 'register' }, el('span', {}, '自己的暫存器'), value), list, button);
      return { node: node, value: value, list: list, button: button };
    });
    cards.style.setProperty('--n', state.threads);
    cards.classList.toggle('long', program.length > 6);
    cards.replaceChildren(...cardNodes.map(card => card.node));
  }
  function buildHistory() {
    const names = Array.from({ length: state.threads }, (_, k) => threadName(k + 1));
    const row = (step, i) => el('tr', { 'data-at': i, onclick: () => { state.playing = false; go(i); } }, el('td', {}, el('button', { 'aria-label': '看第' + i + '步' }, String(i))), el('td', { class: step.event ? 'who' + step.event.thread : '' }, step.event ? threadName(step.event.thread) : ''), el('td', {}, !step.event ? '開始' : (step.event.result === 'wait' ? '要' : '') + OPERATIONS[step.event.operation] + ' ' + step.event.operation + (step.event.result === 'wait' ? '，在等' : '')),
      el('td', { class: 'num main' + (step.event && step.event.operation === 'STORE' && step.event.lost.length ? ' lost' : '') }, String(step.state.counter)), step.state.threads.map(thread => el('td', { class: 'num' }, thread.register === null ? '–' : String(thread.register))),
      state.mode === 'none' ? null : el('td', {}, step.state.lock ? threadName(step.state.lock) : '–'));
    history.replaceChildren(el('table', {}, el('thead', {}, el('tr', {}, ['第幾步', '誰', '做什麼', '計數器', ...names.map(name => name + '的暫存器'), ...(state.mode === 'none' ? [] : ['鎖在誰手上'])].map(name => el('th', { scope: 'col' }, name)))), el('tbody', {}, steps.map(row))));
  }

  const list = ids => ids.map(threadName).join('、');
  function words(step) {
    const event = step.event;
    const who = threadName(event.thread);
    const counter = step.state.counter;
    if (event.operation === 'LOCK') return event.result === 'got' ? [who + '拿到鎖', '別人要等' + who + '還鎖，才能進來。'] : [who + '也要拿鎖，可是鎖在' + threadName(event.owner) + '那裡', '只好等。' + threadName(event.owner) + '還鎖之後才會輪到' + who + '。'];
    if (event.operation === 'LOAD') return [who + '讀到' + event.value + '，抄進自己的暫存器', '計數器還是' + counter + '，讀取不會改到它。'];
    if (event.operation === 'ADD') return [who + '把暫存器的' + event.before + '加1，變成' + event.value, '計數器還是' + counter + '，別人看不到' + who + '的暫存器。'];
    if (event.operation === 'UNLOCK') return [who + '還鎖' + (event.next ? '，換' + threadName(event.next) + '拿到' : ''), event.next ? threadName(event.next) + '不用再等，可以往下做了。' : '現在誰都可以來拿。'];
    if (event.lost.length === 0) return [who + '把' + event.value + '寫回，計數器從' + event.before + '變成' + event.value, who + '讀完之後沒有別人改過，這次有算到。'];
    const others = list([...new Set(event.lost)]);
    return [who + '把' + event.value + '寫回，把' + others + '加的蓋掉了', who + '讀的時候，' + others + '還沒寫回去，所以' + who + '算出來的還是舊的。這叫Lost Update。'];
  }
  function tell(title, why) {
    if (sayTitle.textContent !== title) sayTitle.textContent = title;
    if (sayWhy.textContent !== why) sayWhy.textContent = why;
  }

  function paint() {
    const current = now();
    const step = steps[state.at];
    const over = done();
    if (state.at === 0) tell(state.threads + '個執行緒各加' + state.loops + '次，最後應該是' + goal(), '點一個執行緒，它就做下一步。試試看做到一半就換人。');
    else if (over) {
      const last = current.counter;
      tell(last === goal() ? '計數器是' + last + '，都有算到' : '計數器是' + last + '，少算了' + (goal() - last) + '次', last === goal() ? (state.mode === 'mutex' ? '有鎖的時候，不管怎麼點都會是' + goal() + '。' : '這次剛好沒事。換個順序就不一定了。') : '每個人都做完了，可是有人是拿舊的數字去加的。');
    } else tell(...words(step));
    const [, value, note] = shared.children;
    if (value.textContent !== String(current.counter)) value.textContent = current.counter;
    note.textContent = state.mode === 'none' ? '沒有鎖' : current.lock ? '鎖在' + threadName(current.lock) + '那裡' + (current.queue.length ? '，' + list(current.queue) + '在等' : '') : '鎖沒有人拿';
    shared.classList.toggle('lost', Boolean(step.event && step.event.operation === 'STORE' && step.event.lost.length));
    cardNodes.forEach((card, k) => {
      const thread = current.threads[k];
      const operation = nextOperation(current, thread.id);
      card.value.textContent = thread.register === null ? '–' : thread.register;
      [...card.list.children].forEach((item, i) => { item.className = i < thread.pc ? 'past' : i === thread.pc ? 'next' : ''; });
      card.node.classList.toggle('now', Boolean(step.event && step.event.thread === thread.id));
      card.button.disabled = !canStepSync(current, thread.id);
      card.button.textContent = thread.waiting ? '在等鎖' : operation ? threadName(thread.id) + '：' + OPERATIONS[operation] + ' ' + operation : '做完了';
      const active = card.list.children[Math.min(thread.pc, card.list.children.length - 1)];
      card.list.scrollTop = Math.max(0, active.offsetTop - card.list.offsetTop - card.list.clientHeight / 2);
    });
    paintSum(over);
    [...history.querySelectorAll('tbody tr')].forEach((row, i) => { row.className = i === state.at ? 'now' : i > state.at ? 'later' : ''; if (i === state.at) history.scrollTop = Math.max(0, row.offsetTop - history.clientHeight * .6); });
    bar.show({ playing: state.playing, over: over, at: state.at, last: state.at === steps.length - 1, label: state.at === steps.length - 1 ? '自動做完' : '播放', text: '第' + state.at + '步' });
  }
  function paintSum(over) {
    const parts = [];
    if (over && state.mode !== 'mutex') parts.push(el('button', { class: 'small', onclick: () => again('mutex') }, '三步都拿鎖，用一樣的順序再跑一次'));
    if (over && state.mode === 'mutex') parts.push(el('button', { class: 'small', onclick: () => again('none') }, '拿掉鎖，用一樣的順序再跑一次'));
    if (over && state.threads === 2 && state.loops === 1) {
      const counts = countSyncResults(listSyncOrders(options()));
      const all = Object.values(counts).reduce((total, item) => total + item, 0);
      parts.push(el('span', { class: 'formula' }, '所有的順序有' + all + '種：' + Object.keys(counts).sort((a, b) => b - a).map(value => counts[value] + '種得到' + value).join('，') + '。這是排法的數量，不是機率。'));
    }
    sum.hidden = parts.length === 0;
    sum.replaceChildren(...parts);
  }

  function press(id) {
    if (!canStepSync(now(), id)) return;
    state.order = state.order.slice(0, state.at).concat(id);
    state.playing = false;
    steps = replaySync(options(), state.order).steps;
    state.at = steps.length - 1;
    const kept = document.activeElement;
    buildHistory();
    saveAddress(address());
    paint();
    if (kept && kept.isConnected && kept.disabled) { const other = cardNodes.find(card => !card.button.disabled); if (other) other.button.focus({ preventScroll: true }); }
  }
  function go(at) { state.at = clamp(at, 0, steps.length - 1); paint(); }
  function toggle() {
    if (!state.playing && done()) state.at = 0;
    if (state.at === steps.length - 1 && !done()) { arrange('turns', state.at); return; }
    state.playing = !state.playing;
    state.hold = 400;
    paint();
  }
  function move(by) { state.playing = false; go(state.at + by); }
  function tick(ms) {
    if (!state.playing) return;
    state.hold -= ms * state.speed;
    if (state.hold > 0) return;
    if (state.at >= steps.length - 1) { state.playing = false; paint(); return; }
    go(state.at + 1);
    state.hold = 1700;
    if (state.at >= steps.length - 1) { state.playing = false; paint(); }
  }
  function key(event) {
    const id = 'abcd'.indexOf(event.key.toLowerCase()) + 1;
    if (event.key.length === 1 && id > 0 && id <= state.threads) { press(id); return true; }
    if (event.key === 'ArrowRight') { move(1); return true; }
    if (event.key === 'ArrowLeft') { move(-1); return true; }
    if (event.key === ' ' && event.target.tagName !== 'BUTTON') { toggle(); return true; }
    if (/^[1-4]$/.test(event.key)) { change({ mode: SYNC_RULES[Number(event.key) - 1].key }); return true; }
    return false;
  }
  function layout() {
    if (!root.isConnected || root.clientWidth === 0) return;
    root.classList.toggle('compact', root.clientWidth < 760);
    root.classList.toggle('slim', root.clientWidth < 1080);
    paint();
  }
  new ResizeObserver(() => layout()).observe(root);
  refresh();
  return { layout: layout, tick: tick, key: key, state: state, address: address, load: load, refresh: refresh, press: press, go: go, arrange: arrange, again: again, steps: () => steps };
}
