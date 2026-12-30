/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const bitsOf = text => [...text].map(Number);
const BUFFER_EXAMPLES = [
  { name: '按下去就播', ask: '按下去就播，途中會轉圈幾次？', net: '11011111100110', total: 10, slots: 3, start: 1 },
  { name: '多存1秒', ask: '先等5秒，會比先等4秒更順嗎？', net: '11011111100110', total: 10, slots: 3, start: 5, other: { slots: 3, start: 4 } },
  { name: '一次斷5秒', ask: '3個位子和6個位子，哪一個撐得過去？', net: '111111000001111', total: 10, slots: 3, start: 3, other: { slots: 6, start: 6 } },
  { name: '網路很慢', ask: '1段要下載2秒，12個位子會比3個位子順嗎？', net: '1', each: 2, total: 10, slots: 3, start: 2, other: { slots: 12, start: 2 } },
  { name: '一下通一下斷', ask: '通1秒就斷1秒，12個位子會比3個位子順嗎？', net: '10', total: 10, slots: 3, start: 1, other: { slots: 12, start: 1 } },
  { name: '小挑戰：最少幾個位子', ask: '途中都不轉圈，最少要幾個位子？', net: '1110001110011', total: 12, slots: 2, start: 2 }
];
function leastStart(net, total, slots, each = 1) {
  for (let start = 1; start <= BUFFER_LIMITS.start; start++) {
    const run = simulateBuffer({ net: net, total: total, slots: slots, start: start, each: each });
    if (run.finished && run.stalls === 0) return { start: start, end: run.end };
  }
  return null;
}

function mountBuffer(root) {
  const setupOf = item => ({ net: bitsOf(item.net), each: item.each || 1, total: item.total, slots: item.slots, start: item.start, other: item.other ? Object.assign({}, item.other) : null });
  const state = Object.assign({ example: 0, at: 0, begun: false, playing: false, speed: 1, hold: 0, curve: false }, setupOf(BUFFER_EXAMPLES[0]), fromAddress() || {});
  let main = null;
  let side = null;

  function fromAddress() {
    const query = new URLSearchParams(location.search);
    const net = query.get('net') || '', whole = name => (/^\d{1,3}$/.test(query.get(name) || '') ? Number(query.get(name)) : NaN);
    if (!/^[01]+$/.test(net)) return null;
    const setup = { net: bitsOf(net), each: query.has('each') ? whole('each') : 1, total: whole('total'), slots: whole('slots'), start: whole('start') };
    if (checkBuffer(setup).length) return null;
    const pair = (query.get('vs') || '').match(/^(\d{1,3})-(\d{1,3})$/), other = pair ? { slots: Number(pair[1]), start: Number(pair[2]) } : null;
    const fits = other && checkBuffer(Object.assign({}, setup, other)).length === 0;
    return Object.assign(setup, { example: -1, other: fits ? other : null, curve: query.has('curve') });
  }
  function address() {
    return '?lab=stream&net=' + state.net.join('') + (state.each > 1 ? '&each=' + state.each : '') + '&total=' + state.total + '&slots=' + state.slots + '&start=' + state.start + (state.other ? '&vs=' + state.other.slots + '-' + state.other.start : '') + (state.curve ? '&curve' : '');
  }

  const examplePick = el('select', { 'aria-label': '換一題', onchange: () => load(Object.assign(setupOf(BUFFER_EXAMPLES[Number(examplePick.value)]), { example: Number(examplePick.value) })) }, BUFFER_EXAMPLES.map((item, i) => el('option', { value: i }, item.name)), el('option', { value: -1, disabled: true }, '自己改的'));
  const change = act => { act(); state.example = -1; restart(); };
  const number = (label, name, low, high) => stepper(label, () => state[name], value => change(() => { state[name] = value; }), low, high);
  const total = number('影片有幾段', 'total', 1, BUFFER_LIMITS.total);
  const each = number('1段要下載幾秒', 'each', 1, BUFFER_LIMITS.each);
  const length = stepper('網路時間表有幾秒', () => state.net.length, value => change(() => { state.net = Array.from({ length: value }, (_, i) => (i < state.net.length ? state.net[i] : 1)); }), 1, BUFFER_LIMITS.net);
  const bits = el('div', { class: 'bits', role: 'group', 'aria-label': '每一秒網路通不通，點一下就換' });
  const all01 = bit => change(() => { state.net = state.net.map(() => bit); });
  const slots = number('暫存區幾個位子', 'slots', 1, BUFFER_LIMITS.slots);
  const start = number('先等幾秒再播', 'start', 1, BUFFER_LIMITS.start);
  const versus = el('button', { class: 'small', onclick: () => change(() => { state.other = state.other ? null : { slots: state.slots < BUFFER_LIMITS.slots ? Math.min(BUFFER_LIMITS.slots, state.slots * 2) : 3, start: state.start }; }) });
  const second = (label, name, high) => stepper(label, () => (state.other ? state.other[name] : 1), value => change(() => { state.other[name] = value; }), 1, high);
  const otherSlots = second('另一組幾個位子', 'slots', BUFFER_LIMITS.slots), otherStart = second('另一組先等幾秒', 'start', BUFFER_LIMITS.start);
  const swap = el('button', { class: 'small', onclick: () => change(() => { const { slots, start } = state; Object.assign(state, state.other, { other: { slots: slots, start: start } }); }) }, '兩組對調');
  const pair = el('div', { class: 'second' }, otherSlots.node, otherStart.node);
  const bench = el('div', { class: 'bench' },
    section(1, '影片和網路', examplePick, total.node, each.node, length.node, bits, el('div', { class: 'plans' }, el('button', { class: 'small', onclick: () => all01(1) }, '全部都通'), el('button', { class: 'small', onclick: () => all01(0) }, '全部斷線'), el('button', { class: 'small', onclick: () => surprise() }, '隨機出一題')), el('p', { class: 'hint' }, '影片1段播1秒。網路通的時候才會下載，斷線就先停著，通了再接著下載。時間表走完會從頭再來一次。')),
    section(2, '怎麼存', null, slots.node, start.node, el('div', { class: 'plans' }, versus, swap), pair, el('p', { class: 'hint' }, '每一秒先看要不要播，再看能不能下載。這一秒下載好的，下一秒才能播。')));
  const fold = foldBench(root, bench);

  const sayTitle = el('b');
  const sayWhy = el('span');
  const say = el('div', { class: 'say', 'aria-live': 'polite' }, sayTitle, sayWhy);
  const tables = el('div', { class: 'tables' });
  const sum = el('div', { class: 'sum' });
  const curveBox = el('div', { class: 'curve', hidden: true });
  const bar = playbar({ toggle: toggle, move: move, speed: value => { state.speed = value; } });
  root.append(el('div', { class: 'show' }, say, tables, sum, curveBox, bar.node));

  const run = item => simulateBuffer({ net: state.net, each: state.each, total: state.total, slots: item.slots, start: item.start });
  const last = () => Math.max(main.end, side ? side.end : 0);
  const called = item => item.slots + '個位子，先等' + item.start + '秒';

  function load(setup) {
    Object.assign(state, { example: -1, each: 1, other: null, curve: false }, setup);
    restart();
  }
  function surprise() {
    for (let turn = 0; turn < 400; turn++) {
      const net = Array.from({ length: 12 + Math.floor(Math.random() * 5) }, () => (Math.random() < .66 ? 1 : 0)), setup = { net: net, total: 10, slots: 3, start: 1 };
      const plain = simulateBuffer(setup), way = leastStart(net, 10, 4);
      if (!plain.finished || plain.stalls < 2 || !way || way.start > 10) continue;
      load(setup);
      return;
    }
  }
  function restart() {
    Object.assign(state, { at: 0, begun: false, playing: false, hold: 0 });
    refresh();
  }
  function refresh() {
    main = run(state);
    side = state.other ? run(state.other) : null;
    examplePick.value = state.example;
    for (const item of [total, each, length, slots, start, otherSlots, otherStart]) item.show();
    const held = bits.contains(document.activeElement) ? [...bits.children].indexOf(document.activeElement) : -1;
    bits.replaceChildren(...state.net.map((bit, i) => el('button', { class: bit ? 'on' : '', 'aria-pressed': Boolean(bit), 'aria-label': '第' + (i + 1) + '秒，' + (bit ? '通' : '斷'), onclick: () => change(() => { state.net[i] = 1 - bit; }) }, el('small', {}, String(i + 1)), bit ? '通' : '斷')));
    if (held >= 0 && bits.children[held]) bits.children[held].focus({ preventScroll: true });
    versus.textContent = state.other ? '不用比了' : '跟另一組比';
    pair.hidden = swap.hidden = !state.other;
    fold.say(state.total + '段，' + (state.each > 1 ? '1段下載' + state.each + '秒，' : '') + called(state) + (state.other ? '，跟' + called(state.other) + '比' : ''));
    grids = [[main, state], ...(side ? [[side, state.other]] : [])].map(([result, item]) => makeTable(result, item));
    tables.classList.toggle('pair', side !== null);
    tables.replaceChildren(...grids.map(grid => grid.node));
    saveAddress(address());
    layout();
  }

  let grids = [];
  const ROWS = [['net', '網路', ''], ['got', '下載', ''], ['play', '播放', ''], ['full', '存著幾段', 'full'], ['empty', '還有幾個空位', 'empty']];
  function makeTable(result, item) {
    const cells = Array.from({ length: result.end }, () => ({}));
    const facts = el('span', { class: 'facts' });
    const spots = el('div', { class: 'spots', role: 'img', style: '--n:' + item.slots + ';--six:' + Math.min(6, item.slots) }, Array.from({ length: item.slots }, () => el('i', {}, el('small'), el('b'), el('small'))));
    const count = side ? last() : result.end;
    const node = el('div', { class: 'frames flow' }, el('p', { class: 'chart-name' }, el('b', {}, called(item)), facts), spots, el('div', { class: 'scroll', tabindex: 0, role: 'group', 'aria-label': called(item) + '，每一秒發生什麼' }, el('table', {},
      el('thead', {}, el('tr', {}, el('th', { scope: 'row' }, '第幾秒'), Array.from({ length: count }, (_, i) => { const cell = el('th', { scope: 'col' }, i < result.end ? el('button', { 'aria-label': '看第' + (i + 1) + '秒', onclick: () => { state.begun = true; state.playing = false; go(i + 1); } }, String(i + 1)) : ''); if (cells[i]) cells[i].top = cell; return cell; }))),
      el('tbody', {}, ROWS.map(([key, name, term]) => el('tr', {}, el('th', { scope: 'row' }, name, term ? el('small', {}, term) : null), Array.from({ length: count }, (_, i) => { const cell = el('td'); if (cells[i]) cells[i][key] = cell; else cell.className = 'none'; return cell; })))))));
    return { node: node, scroll: node.lastChild, cells: cells, facts: facts, spots: spots, item: item };
  }
  const LOOK = { net: step => (step.bit ? ['通', 'on'] : ['斷', 'off']), got: step => (step.link === 'down' ? [String(step.got), ''] : step.link === 'load' ? [step.next + '…', 'soft'] : step.link === 'full' ? ['滿', 'full'] : step.link === 'rest' ? ['好了', 'soft'] : ['', '']), play: step => (step.play === 'save' ? ['先等', 'soft'] : step.play === 'wait' ? ['在等', 'no'] : [String(step.play), 'yes']), full: step => [String(step.count), 'fill'], empty: (step, item) => [String(item.slots - step.count), ''] };
  function paintTable(grid, result) {
    const item = grid.item, done = Math.min(state.at, result.end), fork = side ? firstFork() : -1;
    grid.cells.forEach((column, i) => {
      const shown = i < state.at, now = state.begun && i === state.at - 1, step = Object.assign({ bit: state.net[i % state.net.length] }, result.steps[i]);
      column.top.className = (now ? 'now' : shown ? 'past' : '') + (shown && i === fork ? ' fork' : '');
      for (const [key] of ROWS) {
        const cell = column[key], [text, look] = shown || key === 'net' ? LOOK[key](step, item) : ['', ''];
        if (cell.textContent !== text) cell.textContent = text;
        cell.className = look + (now ? ' now' : '') + (key === 'net' && !shown ? ' later' : '');
        if (key === 'full') cell.style.setProperty('--fill', shown ? Math.round(step.count / item.slots * 100) + '%' : '0%');
      }
    });
    const now = done ? result.steps[done - 1] : null, sofar = result.steps.slice(0, done);
    const stalls = sofar.filter((step, i) => step.play === 'wait' && (i === 0 || sofar[i - 1].play !== 'wait')).length, waited = sofar.filter(step => step.play === 'wait').length;
    grid.facts.replaceChildren(el('b', {}, '途中轉圈' + stalls + '次'), el('span', {}, '途中等' + waited + '秒'), state.begun && done === result.end ? el('span', {}, result.finished ? '第' + result.end + '秒播完' : '沒播完') : '');
    const tray = now ? now.tray : new Array(item.slots).fill(null);
    const read = now ? (now.from === null ? now.read : (now.read + 1) % item.slots) : 0, write = now ? (now.to === null ? now.write : (now.write + 1) % item.slots) : 0;
    const more = !now || now.next !== null, left = !now || now.shown < state.total;
    [...grid.spots.children].forEach((spot, i) => {
      spot.className = tray[i] === null ? '' : 'has';
      const [put, seat, take] = spot.children;
      seat.textContent = tray[i] === null ? '' : String(tray[i]);
      put.textContent = more && i === write ? (tray[i] === null ? '下一個放' : '等空位') : '';
      take.textContent = left && i === read ? (tray[i] === null ? '等片段' : '下一個播') : '';
    });
    grid.spots.setAttribute('aria-label', '暫存區：' + (tray.some(item => item !== null) ? tray.map((n, i) => '第' + (i + 1) + '個位子' + (n === null ? '空的' : '是第' + n + '段')).join('，') : '全部都是空的'));
    const target = grid.cells[clamp(state.at - 1, 0, result.end - 1)].top, box = grid.scroll;
    if (box.scrollWidth > box.clientWidth + 2) box.scrollLeft = Math.max(0, target.offsetLeft - box.clientWidth * .55);
  }

  function tell(title, why) {
    if (sayTitle.textContent !== title) sayTitle.textContent = title;
    if (sayWhy.textContent !== why) sayWhy.textContent = why;
  }
  function firstFork() {
    const many = Math.min(main.end, side.end);
    for (let i = 0; i < many; i++) if (main.steps[i].play !== side.steps[i].play || main.steps[i].link !== side.steps[i].link) return i;
    return main.end === side.end ? -1 : many;
  }
  const net = (step, item) => (step.link === 'down' ? '下載第' + step.got + '段' : step.link === 'load' ? '第' + step.next + '段還沒下載完，' + (step.count === item.slots ? '位子都滿了也沒關係，' : '') + '先放在下載那邊' : step.link === 'cut' ? '網路斷了，' + (step.part[1] > 0 ? '第' + step.next + '段先停住' : '沒有下載') : step.link === 'full' ? '網路是通的，可是' + item.slots + '個位子都滿了，' + (step.part[1] > 0 ? '第' + step.next + '段先停住' : '沒有地方放') : state.total + '段都下載好了');
  const screen = step => (step.play === 'save' ? '還沒開始播，先存著' : step.play === 'wait' ? '在轉圈，等第' + (step.shown + 1) + '段' : '播第' + step.play + '段');
  const parts = (result, item) => '開始播之前等' + Math.min(item.start, result.end) + '秒，途中等' + result.waited + '秒，加起來等' + (Math.min(item.start, result.end) + result.waited) + '秒。';
  function ending(result, item) {
    if (result.reason === 'offline') return ['網路一直都是斷的，影片永遠播不完', '一段都沒有下載到，所以只算到第' + result.end + '秒。'];
    if (result.reason === 'long') return ['過了' + result.end + '秒還沒播完', '太久了，只算到第' + result.end + '秒，播到第' + result.steps[result.end - 1].shown + '段。途中轉圈' + result.stalls + '次，等了' + result.waited + '秒。'];
    return ['途中轉圈' + result.stalls + '次，第' + result.end + '秒播完', parts(result, item) + (result.lost ? '有' + result.lost + '秒網路是通的，可是沒有空位，下載只能等。' : '')];
  }
  function speak() {
    const example = BUFFER_EXAMPLES[state.example], over = state.at >= last();
    if (!state.begun) { tell(example ? example.ask : side ? '哪一組比較順？' : '途中會轉圈幾次？', '先猜猜看，再按播放。'); return; }
    if (state.at === 0) { tell('暫存區現在是空的', '按下一步，一秒一秒看。'); return; }
    if (side) { compare(over); return; }
    if (over) { tell(...ending(main, state)); return; }
    const step = main.steps[state.at - 1];
    tell('第' + state.at + '秒：' + screen(step), net(step, state) + '。暫存區' + (step.count ? '有' + step.count + '段' : '是空的') + '。');
  }
  function compare(over) {
    const names = ['上面', '下面'], fork = firstFork();
    if (over) {
      if (!main.finished || !side.finished) { tell([main, side].map((result, i) => names[i] + (result.finished ? '第' + result.end + '秒播完' : '沒有播完')).join('，'), main.reason === 'offline' ? '網路一直都是斷的，怎麼存都一樣。' : '超過' + BUFFER_LIMITS.seconds + '秒的就不算了。'); return; }
      const same = fork < 0;
      tell(same ? '兩組一模一樣，都是第' + main.end + '秒播完' : main.end === side.end ? '兩組都是第' + main.end + '秒播完' : (main.end < side.end ? names[0] : names[1]) + '比較早播完，差' + Math.abs(main.end - side.end) + '秒', [[main, state], [side, state.other]].map(([result, item], i) => names[i] + '途中轉圈' + result.stalls + '次、等' + result.waited + '秒，開始播之前等' + item.start + '秒').join('；') + '。');
      return;
    }
    const [a, b] = [main, side].map(result => result.steps[Math.min(state.at, result.end) - 1]);
    const word = (step, result) => (state.at > result.end ? '播完了' : screen(step));
    if (state.at - 1 === fork) { tell('從第' + state.at + '秒開始不一樣', names[0] + word(a, main) + '，' + net(a, state) + '；' + names[1] + word(b, side) + '，' + net(b, state.other) + '。'); return; }
    const x = word(a, main), y = word(b, side);
    tell('第' + state.at + '秒：' + (x === y ? '兩組都' + (x[0] === '還' ? x : x) : names[0] + x + '，' + names[1] + y), '暫存區上面有' + a.count + '段，下面有' + b.count + '段。');
  }

  function paint() {
    paintTable(grids[0], main);
    if (side) paintTable(grids[1], side);
    speak();
    const over = state.at >= last();
    sum.replaceChildren(el('span', { class: 'key' }, el('i', { class: 'no' }, '等'), '途中轉圈'), el('span', { class: 'key' }, el('i', { class: 'lost' }, '滿'), '網路通，但是沒有空位'), state.each > 1 ? el('span', { class: 'key' }, el('i', { class: 'soft' }, '…'), '還在下載') : '', el('button', { class: 'link', 'aria-expanded': state.curve, onclick: () => { state.curve = !state.curve; saveAddress(address()); layout(); } }, state.curve ? '收起每種位子數' : '看每種位子數的結果'));
    curveBox.hidden = !state.curve;
    if (state.curve) drawEach();
    bar.show({ playing: state.playing, over: over, at: state.at, text: '第' + state.at + '秒，共' + last() + '秒' });
  }
  let drawn = '';
  function drawEach() {
    const mark = address();
    if (drawn === mark) return;
    drawn = mark;
    const list = Array.from({ length: BUFFER_LIMITS.slots }, (_, i) => ({ slots: i + 1, now: run({ slots: i + 1, start: state.start }), way: leastStart(state.net, state.total, i + 1, state.each) }));
    const soon = Math.min(...list.filter(item => item.way).map(item => item.way.end)), best = list.find(item => item.way && item.way.end === soon);
    const row = (name, value) => el('tr', {}, el('th', { scope: 'row' }, name), list.map(item => el('td', { class: item.slots === state.slots ? 'now' : '' }, value(item))));
    curveBox.replaceChildren(el('p', { class: 'chart-name' }, el('b', {}, '1到12個位子，各會怎樣'), el('small', {}, best ? '途中都不轉圈，又最早播完：' + best.slots + '個位子，先等' + best.way.start + '秒' : '這段網路，不管幾個位子都沒辦法不轉圈')), el('div', { class: 'scroll frames', tabindex: 0, role: 'group', 'aria-label': '每種位子數的結果' }, el('table', { class: 'each' }, el('thead', {}, el('tr', {}, el('th', { scope: 'row' }, '幾個位子'), list.map(item => el('th', { scope: 'col', class: item.slots === state.slots ? 'now' : '' }, el('button', { 'aria-label': '換成' + item.slots + '個位子', onclick: () => change(() => { state.slots = item.slots; }) }, String(item.slots)))))), el('tbody', {}, row('先等' + state.start + '秒，轉圈幾次', item => (item.now.finished ? String(item.now.stalls) : '沒播完')), row('至少先等幾秒才不轉圈', item => (item.way ? String(item.way.start) : '不行')), row('那樣第幾秒播完', item => (item.way ? String(item.way.end) : ''))))));
  }

  function go(at) {
    state.at = clamp(at, 0, last());
    paint();
  }
  function toggle() {
    if (!state.playing && state.at >= last()) state.at = 0;
    state.begun = true;
    state.playing = !state.playing;
    state.hold = 450;
    if (state.playing && root.classList.contains('open')) fold.open(false);
    paint();
  }
  function move(by) {
    state.playing = false;
    if (by < 0 && state.at === 0) { state.begun = false; paint(); return; }
    state.begun = true;
    go(state.at + by);
  }
  function tick(ms) {
    if (!state.playing) return;
    state.hold -= ms * state.speed;
    if (state.hold > 0) return;
    if (state.at >= last()) { state.playing = false; paint(); return; }
    go(state.at + 1);
    const step = main.steps[state.at - 1];
    state.hold = side && state.at - 1 === firstFork() ? 3400 : !side && step && (step.play === 'wait' || step.link === 'full') ? 1700 : 950;
    if (state.at >= last()) { state.playing = false; paint(); }
  }
  function key(event) {
    if (event.key === 'ArrowRight') { move(1); return true; }
    if (event.key === 'ArrowLeft') { move(-1); return true; }
    if (event.key === ' ' && event.target.tagName !== 'BUTTON') { toggle(); return true; }
    return false;
  }
  function layout() {
    if (!root.isConnected || root.clientWidth === 0) return;
    root.classList.toggle('compact', root.clientWidth < 760);
    const unit = parseFloat(getComputedStyle(root).fontSize);
    root.style.setProperty('--col', clamp(Math.floor((tables.clientWidth - (root.classList.contains('compact') ? 6.6 : 9.4) * unit) / last()), 34, Math.round(unit * 3.6)) + 'px');
    paint();
  }
  new ResizeObserver(() => layout()).observe(root);
  refresh();
  return { layout: layout, tick: tick, key: key, state: state, address: address, load: load, refresh: refresh, go: at => { state.begun = true; state.playing = false; go(at); }, toggle: toggle, results: () => [main, side] };
}
