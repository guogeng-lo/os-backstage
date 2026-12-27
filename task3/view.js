/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const PAGE_RULES = [
  { key: 'FIFO', plain: '搬走最早進來的', term: 'FIFO', rule: '誰先進記憶體就先搬走誰，中間有沒有再用到都不管。' },
  { key: 'LRU', plain: '搬走最久沒用的', term: 'LRU', rule: '看上一次用到是什麼時候，隔最久的先搬走。' },
  { key: 'CLOCK', plain: '給第二次機會', term: 'CLOCK', rule: '最近用過的會有記號，輪到它時先擦掉記號、放過一次，沒有記號的才搬走。' },
  { key: 'OPT', plain: '先看到後面再選', term: 'OPT', rule: '搬走最晚才會再用到的，次數一定最少。真的電腦看不到後面，只拿來比較。' },
  { key: 'MANUAL', plain: '我自己選', term: '', rule: '滿了就停下來，由你決定搬走誰。' }
];
const PAGE_EXAMPLES = [
  { name: '3格滿了怎麼辦', ask: '記憶體只有3格，會去SSD拿幾次？', text: '1, 2, 1, 3, 4, 1', frames: 3, algo: 'FIFO' },
  { name: '最久沒用的比較好', ask: '哪一種規則去拿的次數比較少？', text: '1, 2, 1, 3, 4, 1', frames: 3, algo: 'FIFO', other: 'LRU' },
  { name: '最早進來的比較好', ask: '只改最後一個，還是同一種比較好嗎？', text: '1, 2, 1, 3, 4, 2', frames: 3, algo: 'FIFO', other: 'LRU' },
  { name: '多給一格反而更多', ask: '3格要拿9次，給它4格會變少嗎？', text: '1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5', frames: 4, algo: 'FIFO', curve: true },
  { name: '長一點的題目', ask: '20次裡面，有幾次要去SSD拿？', text: '7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1', frames: 3, algo: 'LRU', other: 'FIFO' }
];
const ruleOf = key => PAGE_RULES.find(item => item.key === key);

function mountPaging(root) {
  const state = Object.assign({ example: 0, pages: parseReference(PAGE_EXAMPLES[0].text).pages, frames: 3, algo: 'FIFO', other: null, picks: [], at: 0, begun: false, playing: false, speed: 1, hold: 0, curve: false }, fromAddress() || {});
  let main = null;
  let side = null;

  function fromAddress() {
    const query = new URLSearchParams(location.search);
    const found = parseReference((query.get('ref') || '').replace(/-/g, ' '));
    if (found.error) return null;
    const algo = (query.get('algo') || 'FIFO').toUpperCase(), other = (query.get('vs') || '').toUpperCase(), frames = Number(query.get('frames')) || 3;
    if (checkPaging(found.pages, frames, algo === 'MANUAL' ? 'FIFO' : algo).length) return null;
    return { example: -1, pages: found.pages, frames: frames, algo: algo, other: algo !== 'MANUAL' && PAGING_ALGOS.includes(other) && other !== algo ? other : null, curve: query.has('curve') };
  }
  function address() {
    return '?lab=page&ref=' + state.pages.join('-') + '&frames=' + state.frames + '&algo=' + state.algo + (state.other ? '&vs=' + state.other : '') + (state.curve ? '&curve' : '');
  }

  const examplePick = el('select', { 'aria-label': '換一題', onchange: () => loadExample(Number(examplePick.value)) }, PAGE_EXAMPLES.map((item, i) => el('option', { value: i }, item.name)), el('option', { value: -1, disabled: true }, '自己改的'));
  const input = el('input', { type: 'text', class: 'reference', id: 'reference', inputmode: 'text', autocomplete: 'off', spellcheck: 'false', 'aria-describedby': 'reference-note', onchange: () => typed(), onkeydown: event => { if (event.key === 'Enter') typed(); } });
  const note = el('p', { class: 'hint', id: 'reference-note', role: 'status' });
  const HINT = '一個數字是一頁，用逗號或空格隔開，0到999，最多' + MAX_PAGES + '個。';
  const frames = stepper('記憶體有幾格', () => state.frames, value => { state.frames = value; state.example = -1; restart(); }, 1, MAX_FRAMES);
  const rules = choices('搬走誰', PAGE_RULES, chooseAlgo);
  const otherPick = el('select', { onchange: () => { state.other = otherPick.value || null; restart(); } });
  const versus = el('label', { class: 'versus' }, '再跟另一種比', otherPick);
  const bench = el('div', { class: 'bench' },
    section(1, '要看哪些頁', examplePick, el('label', { class: 'typed', for: 'reference' }, '順序（Reference String）'), input, note, el('button', { class: 'add', onclick: () => surprise() }, '隨機出一題，讓FIFO和LRU不一樣'), frames.node),
    section(2, '滿了搬走誰', null, rules, versus, el('p', { class: 'hint' }, '這裡只算去SSD拿的次數，每次拿一頁。假設資料都沒有改過，搬走時不用先寫回去。')));
  const fold = foldBench(root, bench);

  const sayTitle = el('b');
  const sayWhy = el('span');
  const say = el('div', { class: 'say', 'aria-live': 'polite' }, sayTitle, sayWhy);
  const picksRow = el('div', { class: 'decide', hidden: true });
  const tables = el('div', { class: 'tables' });
  const curveBox = el('div', { class: 'curve', hidden: true });
  const sum = el('div', { class: 'sum' });
  const undo = el('button', { class: 'small', onclick: () => undoPick() }, '收回上一個決定');
  const bar = playbar({ toggle: toggle, move: move, speed: value => { state.speed = value; } }, undo);
  root.append(el('div', { class: 'show' }, say, picksRow, tables, sum, curveBox, bar.node));

  const total = () => state.pages.length;
  const waiting = () => state.algo === 'MANUAL' && main.waiting !== null && state.at === main.waiting;
  const run = algo => simulatePaging(state.pages, state.frames, algo);
  const count = (result, at) => (at ? { hits: result.steps[at - 1].hits, faults: result.steps[at - 1].faults } : { hits: 0, faults: 0 });

  function typed() {
    const found = parseReference(input.value);
    const words = { empty: '至少要有一個數字。', length: '最多' + MAX_PAGES + '個，現在有' + found.value + '個。', format: '「' + found.value + '」不行，只能用0到999的數字。' }[found.error];
    input.setAttribute('aria-invalid', Boolean(words));
    note.classList.toggle('bad', Boolean(words));
    note.textContent = words || HINT;
    if (words || found.pages.join() === state.pages.join()) return;
    state.pages = found.pages;
    state.example = -1;
    restart();
  }
  function loadExample(index) {
    const item = PAGE_EXAMPLES[index];
    load({ example: index, pages: parseReference(item.text).pages, frames: item.frames, algo: item.algo, other: item.other || null, curve: Boolean(item.curve) });
  }
  function load(setup) {
    Object.assign(state, { example: -1, other: null, curve: false }, setup);
    restart();
  }
  function surprise() {
    for (let turn = 0; turn < 4000; turn++) {
      const pages = Array.from({ length: 10 }, () => 1 + Math.floor(Math.random() * 5));
      const size = state.frames >= 2 && state.frames <= 4 ? state.frames : 3;
      if (simulatePaging(pages, size, 'FIFO').faults === simulatePaging(pages, size, 'LRU').faults) continue;
      load({ pages: pages, frames: size, algo: 'FIFO', other: 'LRU' });
      return;
    }
  }
  function chooseAlgo(algo) {
    state.algo = algo;
    if (state.other === algo || algo === 'MANUAL') state.other = null;
    restart();
  }
  function restart() {
    Object.assign(state, { at: 0, begun: false, playing: false, hold: 0, picks: [] });
    refresh();
  }
  function compute() {
    main = state.algo === 'MANUAL' ? replayPaging(state.pages, state.frames, state.picks) : run(state.algo);
    side = state.other ? run(state.other) : null;
  }
  function refresh() {
    compute();
    examplePick.value = state.example;
    input.value = state.pages.join(', ');
    input.setAttribute('aria-invalid', false);
    note.textContent = HINT;
    note.classList.remove('bad');
    frames.show();
    markChoice(rules, state.algo);
    otherPick.replaceChildren(el('option', { value: '' }, '不用比'), ...PAGE_RULES.filter(item => item.key !== state.algo && item.key !== 'MANUAL').map(item => el('option', { value: item.key, selected: item.key === state.other }, item.plain)));
    versus.hidden = state.algo === 'MANUAL';
    undo.hidden = state.algo !== 'MANUAL';
    fold.say(state.pages.length + '個，' + state.frames + '格，' + ruleOf(state.algo).plain + (state.other ? '，跟' + ruleOf(state.other).plain + '比' : ''));
    build();
    saveAddress(address());
    layout();
  }

  let grids = [];
  function build() {
    grids = [[main, state.algo], ...(side ? [[side, state.other]] : [])].map(([result, algo]) => makeTable(result, algo));
    tables.classList.toggle('pair', side !== null);
    tables.replaceChildren(...grids.map(grid => grid.node));
  }
  function makeTable(result, algo) {
    const cells = [];
    const row = (name, kind, build) => el('tr', { class: kind }, el('th', { scope: 'row' }, name), state.pages.map((page, i) => { const cell = build(page, i); (cells[i] = cells[i] || {})[kind] = (cells[i][kind] || []).concat(cell); return cell; }));
    const facts = el('span', { class: 'facts' });
    const head = el('p', { class: 'chart-name' }, el('b', {}, ruleOf(algo).plain), el('small', {}, ruleOf(algo).term), facts);
    const node = el('div', { class: 'frames' }, head, el('div', { class: 'scroll', tabindex: 0, role: 'group', 'aria-label': ruleOf(algo).plain + '，每次看完之後記憶體裡有什麼' }, el('table', {},
      el('thead', {}, row('要看', 'ask', (page, i) => el('th', { scope: 'col' }, el('button', { 'aria-label': '第' + (i + 1) + '個，第' + page + '頁', onclick: () => { state.begun = true; state.playing = false; go(i + 1); } }, String(page))))),
      el('tbody', {}, Array.from({ length: state.frames }, (_, k) => row('第' + (k + 1) + '格', 'frame', () => el('td')))),
      el('tfoot', {}, row('結果', 'result', () => el('td')), row('搬走', 'out', () => el('td'))))));
    return { node: node, scroll: node.lastChild, cells: cells, facts: facts, algo: algo };
  }
  function paintTable(grid, result) {
    const fork = side ? findFirstDifference(main, side) : -1;
    grid.cells.forEach((column, i) => {
      const step = result.steps[i];
      const shown = i < state.at && Boolean(step);
      const now = state.begun && (waiting() ? i === state.at : i === state.at - 1);
      column.ask[0].className = (now ? 'now' : shown ? 'past' : '') + (shown && i === fork ? ' fork' : '');
      column.frame.forEach((cell, k) => {
        const page = shown ? step.frames[k] : null;
        const text = page === null || page === undefined ? '' : String(page);
        if (cell.textContent !== text) cell.textContent = text;
        cell.className = (now ? 'now ' : '') + (shown && step.frame === k ? (step.hit ? 'hit' : 'in') : '');
        if (grid.algo === 'CLOCK' && shown && step.references[k]) cell.classList.add('bit');
      });
      const result_ = shown ? (step.hit ? 'H' : 'F') : '';
      if (column.result[0].textContent !== result_) column.result[0].textContent = result_;
      column.result[0].className = shown ? (step.hit ? 'yes' : 'no') : '';
      column.out[0].textContent = shown && step.evicted !== null ? String(step.evicted) : '';
    });
    const done = Math.min(state.at, result.steps.length);
    const now = count(result, done);
    grid.facts.replaceChildren(el('span', {}, 'Hit ' + now.hits + '次'), el('b', {}, 'Fault ' + now.faults + '次'), done ? el('span', {}, '（' + Math.round(now.faults / done * 100) + '%）') : '');
    const target = grid.cells[clamp(state.at - 1, 0, total() - 1)].ask[0];
    const box = grid.scroll;
    const left = target.offsetLeft - box.clientWidth * .55;
    if (box.scrollWidth > box.clientWidth + 2) box.scrollLeft = Math.max(0, left);
  }

  const nth = index => '第' + (index + 1) + '個';
  function reason(step, algo) {
    const gone = '第' + step.evicted + '頁';
    if (algo === 'MANUAL') return '這是你選的。';
    if (algo === 'CLOCK') return (step.scanned.length ? '第' + step.scanned.map(k => k + 1).join('、') + '格有記號，擦掉、先放過。' : '') + '第' + (step.frame + 1) + '格沒有記號，就搬走它。';
    const when = step.values[step.frame];
    if (algo === 'FIFO') return gone + '在' + nth(when) + '就進來了，是最早的。';
    if (algo === 'LRU') return gone + '上次用到是' + nth(when) + '，隔最久了。';
    return when === Infinity ? gone + '後面不會再用到。' : gone + '要到' + nth(when) + '才會再用到，是最晚的。';
  }
  function words(result, algo, at) {
    const step = result.steps[at - 1];
    const page = '第' + step.page + '頁';
    if (step.hit) return ['要看' + page + '，已經在第' + (step.frame + 1) + '格', { FIFO: '不用去拿。進來的先後沒有變，所以它還是照原本的順序被搬走。', LRU: '不用去拿。它剛剛才用過，現在變成最不會被搬走的。', CLOCK: '不用去拿，順便幫它做記號。' }[algo] || '不用去SSD拿。'];
    if (step.evicted === null) return ['要看' + page + '，不在記憶體，去SSD拿', '還有空格，放進第' + (step.frame + 1) + '格，不用搬走誰。'];
    return ['要看' + page + '，滿了，搬走第' + step.evicted + '頁', reason(step, algo)];
  }
  function tell(title, why) {
    if (sayTitle.textContent !== title) sayTitle.textContent = title;
    if (sayWhy.textContent !== why) sayWhy.textContent = why;
  }
  function speak() {
    const example = PAGE_EXAMPLES[state.example];
    const over = state.at >= total();
    if (!state.begun) { tell(example ? example.ask : side ? '哪一種規則去拿的次數比較少？' : state.algo === 'MANUAL' ? '由你決定搬走誰，能不能少拿幾次？' : '這樣會去SSD拿幾次？', state.algo === 'MANUAL' ? '按播放，滿了會停下來等你選。' : '先猜猜看，再按播放。'); return; }
    if (waiting()) { tell('要看第' + state.pages[state.at] + '頁，滿了，搬走誰？', '點下面的按鈕。後面還要看' + (state.pages.slice(state.at + 1).join('、') || '的都看完了') + '。'); return; }
    if (state.at === 0) { tell('記憶體現在是空的', '按下一步，一頁一頁看。'); return; }
    if (side) { compareWords(over); return; }
    if (over) {
      const best = simulatePaging(state.pages, state.frames, 'OPT').faults;
      tell('一共去拿' + main.faults + '次，' + main.hits + '次本來就在', main.faults === best ? '這已經是最少的次數了。' : '如果能先看到後面，最少可以' + best + '次。');
      return;
    }
    tell(...words(main, state.algo, state.at));
  }
  const did = step => (step.hit ? '不用拿' : step.evicted === null ? '放進空格' : '搬走第' + step.evicted + '頁');
  function compareWords(over) {
    const [a, b] = [state.algo, state.other].map(key => ruleOf(key).term);
    const fork = findFirstDifference(main, side);
    if (over) {
      const gap = main.faults - side.faults;
      tell(gap === 0 ? '兩種都去拿' + main.faults + '次' : (gap < 0 ? a : b) + '比較少，差' + Math.abs(gap) + '次', fork < 0 ? '每一步都一樣，換一題試試。' : '從' + nth(fork) + '開始不一樣：' + [[a, main], [b, side]].map(([name, result]) => name + did(result.steps[fork])).join('，') + '。');
      return;
    }
    if (state.at - 1 === fork) {
      const both = [[a, main, state.algo], [b, side, state.other]].map(([name, result, algo]) => [name, result.steps[fork], algo]);
      tell('從這裡開始不一樣：' + both.map(([name, step]) => name + did(step)).join('，'), both.map(([name, step, algo]) => (step.evicted === null ? '' : name + '：' + reason(step, algo))).join(''));
      return;
    }
    const [x, y] = [main, side].map(result => result.steps[state.at - 1]);
    const say = step => (step.hit ? '已經在' : '要去拿');
    tell('要看第' + x.page + '頁，' + (x.hit === y.hit ? '兩邊都' + say(x) : a + say(x) + '，' + b + say(y)), '到這裡，' + a + '拿了' + x.faults + '次，' + b + '拿了' + y.faults + '次。');
  }

  function paint() {
    paintTable(grids[0], main);
    if (side) paintTable(grids[1], side);
    speak();
    const stop = state.begun && waiting();
    picksRow.hidden = !stop;
    if (stop) picksRow.replaceChildren(...main.frames.map((page, k) => el('button', { class: 'small', onclick: () => pick(k) }, '搬走第' + page + '頁', el('small', {}, '第' + (k + 1) + '格'))));
    const over = state.at >= total();
    paintSum(over);
    undo.disabled = state.picks.length === 0;
    bar.show({ playing: state.playing, over: over, at: state.at, stuck: stop, text: '第' + state.at + '個，共' + total() + '個' });
  }
  function paintSum(over) {
    const buttons = [];
    if (!side && state.algo !== 'MANUAL') buttons.push(el('button', { class: 'small', onclick: () => { state.other = state.algo === 'LRU' ? 'FIFO' : 'LRU'; restart(); if (over) toggle(); } }, '跟' + (state.algo === 'LRU' ? 'FIFO' : 'LRU') + '比'));
    if (over && state.algo !== 'MANUAL') buttons.push(el('button', { class: 'small', onclick: () => chooseAlgo('MANUAL') }, '換我自己選'));
    if (over && state.algo === 'MANUAL') buttons.push(el('span', { class: 'scores' }, PAGING_ALGOS.map(algo => el('span', {}, algo + ' ' + run(algo).faults + '次'))));
    buttons.push(el('button', { class: 'link', 'aria-expanded': state.curve, onclick: () => { state.curve = !state.curve; saveAddress(address()); layout(); } }, state.curve ? '收起每種格數' : '看每種格數各拿幾次'));
    sum.replaceChildren(el('span', { class: 'key' }, el('i', { class: 'no' }, 'F'), '去SSD拿（Fault）'), el('span', { class: 'key' }, el('i', { class: 'yes' }, 'H'), '已經在記憶體（Hit）'), state.algo === 'CLOCK' || state.other === 'CLOCK' ? el('span', { class: 'key' }, el('i', { class: 'dot' }), '最近用過的記號') : '', ...buttons);
    curveBox.hidden = !state.curve;
    if (state.curve) drawCurve();
  }

  function drawCurve() {
    const algo = state.algo === 'MANUAL' ? 'FIFO' : state.algo;
    const lines = [algo, ...(state.other ? [state.other] : [])].map((key, i) => ({ key: key, curve: faultCurve(state.pages, key, 7), color: ['#1a1d21', '#2c69a6'][i] }));
    const width = Math.max(280, curveBox.clientWidth), height = 190, left = 34, right = 74, top = 22, bottom = 34;
    const most = Math.max(...lines.flatMap(line => line.curve));
    const x = i => left + (width - left - right) * i / 6, y = value => top + (height - top - bottom) * (1 - value / most);
    const chart = svg('svg', { viewBox: '0 0 ' + width + ' ' + height, height: height, role: 'img', 'aria-label': lines.map(line => line.key + '，1到7格各拿' + line.curve.join('、') + '次').join('；') });
    for (let i = 0; i < 7; i++) chart.append(svg('text', { x: x(i), y: height - 12, class: i + 1 === state.frames ? 'axis on' : 'axis' }, (i + 1) + '格'));
    chart.append(svg('line', { x1: left - 10, x2: x(6) + 10, y1: y(0) + 4, y2: y(0) + 4, class: 'base' }));
    const rises = [];
    lines.forEach((line, n) => {
      const close = i => lines.length > 1 && Math.abs(y(lines[0].curve[i]) - y(lines[1].curve[i])) < 20;
      chart.append(svg('polyline', { points: line.curve.map((value, i) => x(i) + ',' + y(value)).join(' '), fill: 'none', stroke: line.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
      for (const item of findBelady(line.curve)) { rises.push(Object.assign({ key: line.key }, item)); chart.append(svg('line', { x1: x(item.frames - 1), y1: y(item.before), x2: x(item.more - 1), y2: y(item.after), class: 'rise' })); }
      line.curve.forEach((value, i) => {
        chart.append(svg('circle', { cx: x(i), cy: y(value), r: 4.5, fill: line.color, class: 'spot-dot' }));
        const under = close(i) && (line.curve[i] < lines[1 - n].curve[i] || (line.curve[i] === lines[1 - n].curve[i] && n === 1));
        if (!(close(i) && line.curve[i] === lines[1 - n].curve[i] && n === 1)) chart.append(svg('text', { x: x(i), y: y(value) + (under ? 19 : -11), class: 'value' }, String(value)));
      });
      const last = line.curve[6], twin = lines.length > 1 && Math.abs(y(lines[0].curve[6]) - y(lines[1].curve[6])) < 18;
      chart.append(svg('text', { x: x(6) + 14, y: y(last) + 5 + (twin ? (n ? 10 : -8) : 0), class: 'name', fill: line.color }, line.key));
    });
    curveBox.replaceChildren(el('p', { class: 'chart-name' }, el('b', {}, '記憶體給幾格，各要拿幾次'), el('small', {}, rises.length ? rises.map(item => item.key + '從' + item.frames + '格變' + item.more + '格，反而從' + item.before + '次變' + item.after + '次（Bélády異常）').join('；') : '這一題多給幾格都沒有變多')), chart);
  }

  function go(at) {
    state.at = clamp(at, 0, state.algo === 'MANUAL' && main.waiting !== null ? main.waiting : total());
    paint();
  }
  function pick(frame) {
    state.picks.push(frame);
    compute();
    build();
    state.playing = true;
    state.hold = 700;
    layout();
    go(state.at + 1);
  }
  function undoPick() {
    if (!state.picks.length) return;
    state.picks.pop();
    compute();
    build();
    Object.assign(state, { playing: false, at: main.waiting });
    layout();
  }
  function toggle() {
    if (waiting() && state.begun) return;
    if (!state.playing && state.at >= total()) { state.at = 0; if (state.algo === 'MANUAL') { state.picks = []; compute(); build(); layout(); } }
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
    if (waiting() || state.at >= total()) { state.playing = false; paint(); return; }
    const fork = side ? findFirstDifference(main, side) : -1;
    go(state.at + 1);
    state.hold = state.at - 1 === fork ? 3600 : side ? 1000 : main.steps[state.at - 1].evicted !== null ? 2100 : 1300;
    if (state.at >= total() || waiting()) { state.playing = false; paint(); }
  }
  function key(event) {
    if (event.key === 'ArrowRight') { move(1); return true; }
    if (event.key === 'ArrowLeft') { move(-1); return true; }
    if (event.key === ' ' && event.target.tagName !== 'BUTTON') { toggle(); return true; }
    if (/^[1-5]$/.test(event.key)) { chooseAlgo(PAGE_RULES[Number(event.key) - 1].key); return true; }
    return false;
  }
  function layout() {
    if (!root.isConnected || root.clientWidth === 0) return;
    root.classList.toggle('compact', root.clientWidth < 760);
    const unit = parseFloat(getComputedStyle(root).fontSize);
    const room = tables.clientWidth - 4.4 * unit;
    root.style.setProperty('--col', clamp(Math.floor(room / total()), 31, Math.round(unit * 3.9)) + 'px');
    paint();
  }
  new ResizeObserver(() => layout()).observe(root);
  refresh();
  return { layout: layout, tick: tick, key: key, state: state, address: address, load: load, refresh: refresh, go: at => { state.begun = true; state.playing = false; go(at); }, pick: pick, results: () => [main, side] };
}
