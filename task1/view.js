/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const EXAMPLES = [
  { name: '大工作先來', ask: '前面卡著一個大工作，後面要等多久？', jobs: [[0, 24], [0, 3], [0, 3]], algo: 'FCFS', quantum: 4 },
  { name: '短的比較晚到', ask: '短的工作晚一點才到，可以插隊嗎？', jobs: [[0, 8], [1, 4], [2, 9], [3, 5]], algo: 'SJF', quantum: 4 },
  { name: '輪流做', ask: '每個人輪流做一點，誰會先做完？', jobs: [[0, 6], [1, 4], [2, 5], [3, 2]], algo: 'RR', quantum: 2 },
  { name: '剛好同時', ask: '時間剛好用完，又剛好有人來，誰先？', jobs: [[0, 4], [2, 3]], algo: 'RR', quantum: 2 }
];
const LIMIT = { jobs: 8, arrival: 99, burst: 99, quantum: 100, cost: 10 };
const ALGOS = ['FCFS', 'SJF', 'SRTF', 'RR'];
const PAD = 14;
const makeJobs = list => list.map((item, i) => ({ id: 'P' + (i + 1), arrival: item[0], burst: item[1] }));
const nameOf = id => lookOf(id).name;
const withNames = text => text.replace(/P(\d)/g, id => nameOf(id));

function readAddress() {
  const query = new URLSearchParams(location.search);
  const jobs = (query.get('jobs') || '').split(',').map(part => part.split('-').map(Number)).filter(part => part.length === 2);
  const setup = { jobs: makeJobs(jobs), algo: (query.get('algo') || 'FCFS').toUpperCase(), quantum: Number(query.get('q')) || 4, switchCost: Number(query.get('cost')) || 0, newFirst: query.get('tie') !== 'old' };
  const other = (query.get('vs') || '').toUpperCase();
  if (jobs.length === 0) return null;
  const manual = setup.algo === 'MANUAL';
  if (checkJobs(setup.jobs, Object.assign({}, setup, manual ? { algo: 'FCFS' } : {})).length > 0) return null;
  return Object.assign(setup, { other: !manual && ALGOS.includes(other) && other !== setup.algo ? other : null });
}

function mountSchedule(root) {
  const shared = readAddress();
  const state = Object.assign({
    example: shared ? -1 : 0, jobs: makeJobs(EXAMPLES[0].jobs), algo: 'FCFS', other: null, quantum: 4, switchCost: 0, newFirst: true,
    picks: [], begun: false, time: 0, playing: false, speed: 1, glide: null, hold: 0, detail: false, compact: false, open: false
  }, shared || {});
  let main = null;
  let side = null;
  let charts = [];
  let seats = null;

  const setupOf = algo => ({ jobs: state.jobs, algo: algo, quantum: state.quantum, switchCost: state.switchCost, newFirst: state.newFirst });
  const lastTime = () => Math.max(main.total, side ? side.total : 0);
  const axisEnd = () => (state.algo === 'MANUAL' ? Math.max(main.total, simulateSchedule(state.jobs, setupOf('FCFS')).total) : lastTime());
  const eventTimes = () => {
    const times = new Set([0, lastTime()]);
    for (const result of [main, side]) if (result) result.steps.forEach(step => { if (step.events.length) times.add(step.time); });
    return [...times].sort((a, b) => a - b);
  };
  const waitedBy = (result, id, time) => result.steps.slice(0, time).filter(step => step.queue.includes(id) || step.next === id).length;

  const examplePick = el('select', { 'aria-label': '換一題', onchange: () => loadExample(Number(examplePick.value)) }, EXAMPLES.map((item, i) => el('option', { value: i }, item.name)), el('option', { value: -1, disabled: true }, '自己改的'));
  const jobRows = el('div', { class: 'job-rows' });
  const addButton = el('button', { class: 'add', onclick: () => setJobs(state.jobs.map(job => [job.arrival, job.burst]).concat([[0, 3]])) }, '＋ 加一個工作');
  const quantum = stepper('一次做幾秒', () => state.quantum, value => { state.quantum = value; restart(); }, 1, LIMIT.quantum);
  const rules = [...ALGOS, 'MANUAL'].map(algo => el('div', { class: 'rule', 'data-algo': algo },
    el('button', { role: 'radio', onclick: () => chooseAlgo(algo) }, el('i'), el('b', {}, ALGO_INFO[algo].plain), el('small', {}, ALGO_INFO[algo].term)),
    el('div', { class: 'rule-more' }, el('p', {}, ALGO_INFO[algo].rule), algo === 'RR' ? quantum.node : null)));
  const otherPick = el('select', { onchange: () => { state.other = otherPick.value || null; restart(); } });
  const versus = el('label', { class: 'versus' }, '再跟另一種比', otherPick);
  const cost = stepper('換人要花幾秒', () => state.switchCost, value => { state.switchCost = value; restart(); }, 0, LIMIT.cost);
  const tie = el('select', { onchange: () => { state.newFirst = tie.value === 'new'; restart(); } }, el('option', { value: 'new' }, '新來的先排'), el('option', { value: 'old' }, '換下來的先排'));
  const settings = el('details', { class: 'settings' }, el('summary', {}, '更多設定'),
    el('div', {}, cost.node, el('p', {}, '從一個工作換到另一個（Context Switch）花的時間，常見的題目通常當作0。')),
    el('div', {}, el('label', {}, '輪流做的時間用完，又剛好有人來', tie), el('p', {}, '兩種規定都有人用，結果會不一樣。')),
    el('p', {}, '這裡假設只有一個CPU核心，工作不用等檔案或網路。'));
  const brief = el('button', { class: 'brief', 'aria-expanded': false, onclick: () => openBench(!state.open) }, el('span'), el('b'));
  const bench = el('div', { class: 'bench' },
    el('section', {}, el('h2', {}, el('i', {}, '1'), '有哪些工作', examplePick), jobRows, addButton),
    el('section', {}, el('h2', {}, el('i', {}, '2'), '怎麼排'), el('div', { class: 'rules', role: 'radiogroup', 'aria-label': '排法' }, rules), versus, settings));

  const sayTitle = el('b');
  const sayWhy = el('span');
  const say = el('div', { class: 'say', 'aria-live': 'polite' }, sayTitle, sayWhy);
  const chip = el('div', { class: 'chip' }, el('img', { src: (window.ROOT || '') + 'task1/cpu.webp', alt: '' }), el('span'));
  const names = { run: el('span', { class: 'spot' }, 'CPU正在做'), ready: el('span', { class: 'spot' }), fresh: el('span', { class: 'spot' }, '還沒到') };
  const arrow = svg('svg', { class: 'arrow', viewBox: '0 0 34 24', 'aria-hidden': 'true' }, svg('path', { d: 'M14 4L5 12l9 8M28 4l-9 8 9 8' }));
  const tokens = el('div', { class: 'tokens' });
  const stage = el('div', { class: 'stage' }, chip, arrow, Object.values(names), tokens);
  const card = el('div', { class: 'pcb', hidden: true });
  const chartArea = el('div', { class: 'charts' });
  const sum = el('div', { class: 'sum' });
  const playButton = el('button', { class: 'play', onclick: () => togglePlay() });
  const clock = el('output', { class: 'clock' });
  const speed = el('select', { 'aria-label': '速度', onchange: () => { state.speed = Number(speed.value); } }, [[.5, '慢一點'], [1, '正常速度'], [2, '快一點'], [4, '很快']].map(item => el('option', { value: item[0], selected: item[0] === 1 }, item[1])));
  const undo = el('button', { class: 'small', onclick: () => undoPick() }, '收回上一個決定');
  const backButton = el('button', { class: 'small', title: '左右鍵也可以', onclick: () => jump(-1) }, icon('back'), '上一步');
  const nextButton = el('button', { class: 'small', title: '左右鍵也可以', onclick: () => jump(1) }, icon('next'), '下一步');
  const transport = el('div', { class: 'transport' }, playButton, backButton, nextButton, undo, speed, clock);
  const show = el('div', { class: 'show' }, say, stage, chartArea, sum, transport, card);
  root.append(brief, bench, show);

  function openBench(open) {
    state.open = open;
    root.classList.toggle('open', open);
    brief.setAttribute('aria-expanded', open);
    brief.lastChild.textContent = open ? '收起來' : '改題目';
    layout();
  }

  function loadExample(index) {
    const item = EXAMPLES[index];
    Object.assign(state, { example: index, jobs: makeJobs(item.jobs), algo: item.algo, other: null, quantum: item.quantum, switchCost: 0, newFirst: true });
    restart();
  }
  function load(setup) {
    const { jobs, ...rest } = setup;
    Object.assign(state, { example: 0, other: null, quantum: 4, switchCost: 0, newFirst: true, jobs: makeJobs(jobs) }, rest);
    restart();
  }
  function setJobs(list) {
    if (list.length < 1 || list.length > LIMIT.jobs) return;
    state.jobs = makeJobs(list);
    state.example = -1;
    restart();
  }
  function editJob(index, key, value) {
    setJobs(state.jobs.map((job, i) => (i === index ? Object.assign({}, job, { [key]: value }) : job)).map(job => [job.arrival, job.burst]));
  }
  function chooseAlgo(algo) {
    state.algo = algo;
    if (state.other === algo || algo === 'MANUAL') state.other = null;
    restart();
  }
  function compareWith(algo) {
    state.other = algo;
    restart();
    togglePlay();
  }
  function restart() {
    Object.assign(state, { begun: false, time: 0, playing: false, glide: null, hold: 0, picks: [] });
    refresh();
  }

  function compute() {
    main = state.algo === 'MANUAL' ? simulateManual(state.jobs, state.picks, setupOf('FCFS')) : simulateSchedule(state.jobs, setupOf(state.algo));
    side = state.other ? simulateSchedule(state.jobs, setupOf(state.other)) : null;
  }

  function refresh() {
    compute();
    state.time = clamp(state.time, 0, lastTime());
    examplePick.value = state.example;
    addButton.hidden = state.jobs.length === LIMIT.jobs;
    for (const node of rules) {
      const on = node.dataset.algo === state.algo;
      node.classList.toggle('on', on);
      node.firstChild.setAttribute('aria-checked', on);
    }
    quantum.show();
    cost.show();
    tie.value = state.newFirst ? 'new' : 'old';
    otherPick.replaceChildren(el('option', { value: '' }, '不用比'), ...ALGOS.filter(algo => algo !== state.algo).map(algo => el('option', { value: algo, selected: algo === state.other }, ALGO_INFO[algo].plain)));
    versus.hidden = state.algo === 'MANUAL';
    undo.hidden = state.algo !== 'MANUAL';
    stage.hidden = side !== null;
    brief.firstChild.textContent = state.jobs.length + '個工作，' + ALGO_INFO[state.algo].plain + (state.other ? '比' + ALGO_INFO[state.other].plain : '');
    brief.lastChild.textContent = state.open ? '收起來' : '改題目';
    if (jobRows.dataset.key !== JSON.stringify(state.jobs)) paintJobs();
    buildTokens();
    buildCharts();
    saveAddress(address());
    layout();
  }

  function address() {
    const query = ['lab=cpu', 'jobs=' + state.jobs.map(job => job.arrival + '-' + job.burst).join(','), 'algo=' + state.algo];
    if (state.algo === 'RR' || state.other === 'RR') query.push('q=' + state.quantum);
    if (state.other) query.push('vs=' + state.other);
    if (state.switchCost) query.push('cost=' + state.switchCost);
    if (!state.newFirst) query.push('tie=old');
    return '?' + query.join('&');
  }
  function paintJobs() {
    jobRows.dataset.key = JSON.stringify(state.jobs);
    jobRows.replaceChildren(el('span'), el('span', { class: 'head' }, '第幾秒到'), el('span', { class: 'head' }, '要做幾秒'), el('span'));
    state.jobs.forEach((job, i) => {
      const box = (key, low, name) => {
        const input = el('input', { type: 'number', min: low, max: LIMIT[key], value: job[key], 'aria-label': job.id + name });
        input.addEventListener('change', () => { const value = clamp(Math.round(Number(input.value)) || low, low, LIMIT[key]); input.value = value; if (value !== job[key]) editJob(i, key, value); });
        return input;
      };
      jobRows.append(nameTag(job.id), box('arrival', 0, '第幾秒到'), box('burst', 1, '要做幾秒'),
        state.jobs.length > 1 ? el('button', { class: 'drop', 'aria-label': '刪掉' + job.id, onclick: () => setJobs(state.jobs.filter((other, k) => k !== i).map(other => [other.arrival, other.burst])) }, icon('close')) : el('span'));
    });
  }
  const nameTag = id => el('b', { class: 'who' }, jobIcon(lookOf(id).kind), nameOf(id), el('small', {}, id));

  let tokenNodes = {};
  function buildTokens() {
    tokens.replaceChildren();
    tokenNodes = {};
    for (const job of state.jobs) {
      const cells = el('span', { class: 'cells', style: '--cols:' + Math.min(6, job.burst) });
      if (job.burst <= 30) for (let i = 0; i < job.burst; i++) cells.append(el('i'));
      else cells.append(el('u'));
      tokenNodes[job.id] = el('button', { class: 'token', 'data-id': job.id, style: '--job:' + lookOf(job.id).color, onclick: () => clickToken(job.id) }, el('b', {}, jobIcon(lookOf(job.id).kind), nameOf(job.id), el('small', {}, job.id)), cells, el('em'));
      tokens.append(tokenNodes[job.id]);
    }
    card.hidden = true;
  }
  const deciding = () => state.begun && Boolean(main.pending) && state.time >= main.pending.time - 1e-6;
  function clickToken(id) {
    if (deciding() && main.pending.options.includes(id)) {
      const time = state.time;
      state.picks.push(id);
      compute();
      buildCharts();
      layout();
      state.time = time;
      state.playing = true;
      state.hold = 600;
      paint();
      return;
    }
    card.hidden = !card.hidden && card.dataset.id === id;
    card.dataset.id = id;
    paintCard();
  }
  function undoPick() {
    if (state.picks.length === 0) return;
    state.picks.pop();
    compute();
    buildCharts();
    layout();
    Object.assign(state, { time: main.pending.time, playing: false, glide: null });
    paint();
  }

  function whereIs(job, step, time) {
    if (step.running === job.id || step.next === job.id) return 'run';
    if (step.queue.includes(job.id)) return 'ready';
    return job.arrival > time ? 'fresh' : 'done';
  }

  function measureStage() {
    const unit = parseFloat(getComputedStyle(root).fontSize);
    const width = stage.clientWidth;
    if (state.compact) {
      const edge = Math.round(.6 * unit);
      const frame = edge * 2;
      const wide = Math.min((width - frame - unit - 16) / 4, 7.4 * unit);
      return { unit: unit, wide: wide, top: 1.55 * unit + edge, run: edge, line: 1.55 * unit + edge, start: wide + frame + unit, per: 3, fresh: null, row: 0, edge: edge, rows: Math.max(1, Math.ceil((state.jobs.length - 1) / 3)), slim: (width - wide - frame - unit - 24) / 4 };
    }
    const start = 16.4 * unit;
    const share = state.jobs.map(job => {
      const here = state.jobs.filter(other => other.arrival <= job.arrival).length;
      const room = width - start - (here < state.jobs.length ? 9.2 * unit : 0);
      return (room - 8 * (here - 1)) / here;
    });
    const wide = clamp(Math.min(...share), 4 * unit, 6.4 * unit);
    return { unit: unit, wide: wide, top: 1.8 * unit, run: 7.6 * unit, line: 1.8 * unit, start: start, per: 99, fresh: width - 8.6 * unit, row: 0 };
  }

  function paintStage(step, time) {
    const { unit, wide, top, run, line, start, per, fresh, row } = seats;
    const part = clamp(state.time - step.time, 0, 1);
    const choosing = deciding();
    const upNext = state.begun && state.algo !== 'MANUAL' && step.queue.length ? step.queue[pickNext(step.queue, state.algo, step.left)] : null;
    const coming = state.jobs.filter(job => whereIs(job, step, step.time) === 'fresh').sort((a, b) => a.arrival - b.arrival).map(job => job.id);
    const visible = fresh === null ? 8 : Math.max(3, Math.floor((stage.clientHeight - top) / (1.72 * unit)));
    const slim = state.compact && step.queue.length + coming.length > seats.rows * per;
    const place = seat => {
      const first = slim ? 4 : per;
      const [column, floor] = seat < first ? [seat, 0] : [(seat - first) % per, 1 + Math.floor((seat - first) / per)];
      const size = slim && seat < first ? seats.slim : wide;
      return { x: start + column * (size + 8), y: line + floor * row, wide: size };
    };
    stage.classList.toggle('slim', slim);
    for (const job of state.jobs) {
      const node = tokenNodes[job.id];
      const where = whereIs(job, step, step.time);
      const done = job.burst - step.left[job.id] + (step.running === job.id ? part : 0);
      const left = job.burst - done;
      let x = 0;
      let y = top;
      let size = wide;
      if (where === 'run') x = run;
      if (where === 'ready') ({ x, y, wide: size } = place(step.queue.indexOf(job.id)));
      if (where === 'fresh') {
        const seat = coming.indexOf(job.id);
        if (fresh === null) ({ x, y, wide: size } = place(step.queue.length + seat));
        else { x = fresh; y = top + Math.min(seat, visible - 1) * 1.72 * unit; size = 8.6 * unit; }
        node.classList.toggle('far', fresh !== null && seat >= visible);
      }
      if (where === 'done') { x = Number(node.dataset.x || 0); y = top + (state.compact ? 1 : 4) * unit; }
      if (where !== 'done') node.dataset.x = x;
      if (where !== 'fresh') node.classList.remove('far');
      node.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      node.style.width = size + 'px';
      node.dataset.at = where;
      node.tabIndex = where === 'done' ? -1 : 0;
      node.classList.toggle('can', choosing && main.pending.options.includes(job.id));
      node.classList.toggle('up', job.id === upNext);
      const text = where === 'fresh' ? '第' + job.arrival + '秒到' : step.next === job.id ? '換上來' : '剩' + Math.ceil(left - 1e-6) + '秒';
      if (node.lastChild.textContent !== text) node.lastChild.textContent = text;
      if (job.burst <= 30) [...node.children[1].children].forEach((cell, i) => { cell.className = i >= left - 1e-6 ? 'gone' : i > left - 1 + 1e-6 ? 'going' : ''; });
      else node.children[1].firstChild.style.width = left / job.burst * 100 + '%';
    }
    chip.dataset.state = step.running ? 'busy' : step.next ? 'switch' : 'idle';
    chip.lastChild.textContent = step.running || !state.begun ? '' : step.next ? '換人中' : state.time >= main.total && !main.pending ? '做完了' : '空著';
    names.run.textContent = step.running || step.next ? 'CPU正在做' : 'CPU';
    names.ready.style.left = start + 'px';
    names.ready.style.top = (state.compact ? 0 : line - top) + 'px';
    names.ready.hidden = step.queue.length === 0;
    names.ready.textContent = state.begun ? ALGO_INFO[state.algo].line : '還沒開始，先照題目的順序放';
    names.fresh.hidden = coming.length === 0 || (state.compact && step.queue.length > 0);
    names.fresh.textContent = '還沒到' + (coming.length > visible ? '，共' + coming.length + '個' : '');
    names.fresh.style.left = (fresh === null ? start : fresh) + 'px';
    arrow.style.opacity = state.begun && step.queue.length && !state.compact ? 1 : 0;
    arrow.style.left = run + wide + (start - run - wide) / 2 + 'px';
  }

  function buildCharts() {
    charts = [makeChart(main, state.algo)];
    if (side) charts.push(makeChart(side, state.other));
    chartArea.classList.toggle('pair', side !== null);
    chartArea.replaceChildren(...charts.map(chart => chart.node));
  }

  function makeChart(result, algo) {
    const drawing = svg('svg', { class: 'drawing' });
    const track = el('div', { class: 'track', role: 'slider', tabindex: 0, 'aria-label': '時間', 'aria-valuemin': 0 }, drawing);
    const columns = side ? [] : state.detail && !state.compact ? ['finish', 'turnaround', 'waiting', 'response'] : ['waiting'];
    const heads = { finish: '完成', turnaround: '周轉', waiting: state.detail ? '等待' : '等了', response: '回應' };
    const cells = {};
    const facts = el('span', { class: 'facts' });
    const left = el('div', { class: 'left' }, el('span', { class: 'lane' }, 'CPU', state.compact ? null : el('small', {}, '甘特圖')));
    const right = el('div', { class: 'right', style: '--cols:' + columns.length }, columns.map(key => el('span', { class: 'head' }, heads[key])));
    if (!side) for (const job of state.jobs) {
      left.append(nameTag(job.id));
      cells[job.id] = columns.map(key => el('span', { class: key === 'waiting' ? 'num main' : 'num' }));
      right.append(...cells[job.id]);
    }
    const title = side ? el('p', { class: 'chart-name' }, el('b', {}, ALGO_INFO[algo].plain), el('small', {}, ALGO_INFO[algo].term), facts) : null;
    const node = el('div', { class: 'chart' }, title, el('div', { class: 'grid' }, left, track, side ? null : right));
    track.addEventListener('pointerdown', event => {
      const move = at => { const box = track.getBoundingClientRect(); state.time = Math.min(clamp((at.clientX - box.left - PAD) / (box.width - PAD * 2), 0, 1) * axisEnd(), lastTime()); state.glide = null; state.hold = 0; paint(); };
      const end = () => { track.removeEventListener('pointermove', move); track.removeEventListener('pointerup', end); track.removeEventListener('pointercancel', end); state.time = Math.round(state.time); paint(); };
      state.playing = false;
      state.begun = true;
      track.setPointerCapture(event.pointerId);
      move(event);
      track.addEventListener('pointermove', move);
      track.addEventListener('pointerup', end);
      track.addEventListener('pointercancel', end);
    });
    return { node: node, track: track, drawing: drawing, cells: cells, columns: columns, facts: facts, result: result, algo: algo };
  }

  function drawChart(chart, rowHeight) {
    const unit = parseFloat(getComputedStyle(root).fontSize);
    const top = Math.round(unit * 1.9);
    const lane = Math.round(unit * (side && !state.compact ? 2.9 : 2.1));
    const marks = Math.round(unit * 1.75);
    const rows = side ? 0 : state.jobs.length;
    for (const [name, value] of [['--top', top + lane], ['--marks', marks], ['--row', rowHeight]]) chart.node.style.setProperty(name, value + 'px');
    const width = chart.track.clientWidth;
    const end = axisEnd();
    const second = (width - PAD * 2) / end;
    const x = time => PAD + time * second;
    const height = top + lane + marks + rowHeight * rows;
    const clip = 'past' + Math.random().toString(36).slice(2, 8);
    const reveal = svg('rect', { x: 0, y: 0, width: 0, height: height });
    const base = svg('g');
    const past = svg('g', { 'clip-path': 'url(#' + clip + ')' });
    chart.drawing.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    chart.drawing.setAttribute('height', height);
    chart.drawing.replaceChildren(svg('defs', {}, svg('clipPath', { id: clip }, reveal)), base, past);

    base.append(svg('rect', { x: x(0), y: top, width: x(end) - x(0), height: lane, rx: 5, class: 'empty' }));
    const every = [1, 2, 5, 10, 20, 50, 100, 200].find(size => size * second >= 9);
    for (let time = 0; time <= end; time += every) base.append(svg('line', { x1: x(time), x2: x(time), y1: top + lane + 3, y2: top + lane + (time % (every * 5) ? 6 : 10), class: 'tick' }));

    const cubes = (part, id, y, h) => {
      const color = lookOf(id).color;
      const group = svg('g', { class: lookOf(id).pale ? 'cubes pale' : 'cubes', fill: color });
      if (second >= 5) for (let time = part.start; time < part.end; time++) group.append(svg('rect', { x: x(time) + .7, y: y, width: second - 1.4, height: h, rx: Math.min(3.5, second / 5) }));
      else group.append(svg('rect', { x: x(part.start) + .5, y: y, width: Math.max(.6, (part.end - part.start) * second - 1), height: h, rx: 2 }));
      return group;
    };
    let lastMark = -99;
    const numbers = [];
    const place = time => {
      if (x(time) - lastMark < 22) return;
      lastMark = x(time);
      const label = svg('text', { x: x(time), y: top + lane + marks - 6, class: 'mark' }, String(time));
      numbers.push([time, label]);
    };
    place(0);
    for (const part of chart.result.segments) {
      if (part.type === 'run') {
        past.append(cubes(part, part.id, top, lane));
        const wide = (part.end - part.start) * second;
        if (wide > unit * 2.1) {
          const name = wide > unit * 5.4 ? nameOf(part.id) + ' ' + part.id : part.id;
          const half = unit * (name.length > 2 ? 2.4 : .85);
          const middle = x(part.start) + wide / 2;
          past.append(svg('rect', { x: middle - half, y: top + lane / 2 - unit * .6, width: half * 2, height: unit * 1.2, fill: lookOf(part.id).color }), svg('text', { x: middle, y: top + lane / 2, class: lookOf(part.id).pale ? 'label dark' : 'label' }, name));
        }
      }
      if (part.type === 'switch') past.append(svg('rect', { x: x(part.start) + .7, y: top, width: Math.max(.6, (part.end - part.start) * second - 1.4), height: lane, rx: 3, class: 'swap' }));
      place(part.end);
    }

    const waits = [];
    if (!side) state.jobs.forEach((job, i) => {
      const y = top + lane + marks + rowHeight * i;
      const h = Math.min(rowHeight - 6, unit * 1.5);
      const mid = y + rowHeight / 2;
      base.append(svg('line', { x1: x(0), x2: x(end), y1: mid, y2: mid, class: 'rail' }));
      for (const part of partsOf(chart.result, job.id)) {
        if (part.type === 'run') past.append(cubes(part, job.id, mid - h / 2, h));
        else {
          past.append(svg('path', { d: 'M' + (x(part.start) + 1.5) + ' ' + (mid - 4.5) + 'v9M' + (x(part.start) + 1.5) + ' ' + mid + 'H' + (x(part.end) - 1.5) + 'M' + (x(part.end) - 1.5) + ' ' + (mid - 4.5) + 'v9', class: 'waited' }));
          const plate = svg('rect', { y: mid - unit * .62, height: unit * 1.24, class: 'wait-plate' });
          const text = svg('text', { y: mid, class: 'wait-text' });
          past.append(plate, text);
          waits.push({ part: part, text: text, plate: plate });
        }
      }
    });
    const head = svg('g', { class: 'playhead' }, svg('line', { y1: top - 4, y2: height }), svg('rect', { y: 1, height: top - 5, rx: 4 }), svg('text', { y: (top - 3) / 2 }));
    chart.drawing.append(head, ...numbers.map(item => item[1]));
    if (side) {
      const first = firstDifference();
      if (first >= 0) { chart.flag = svg('path', { class: 'flag', d: 'M' + x(first) + ' ' + (top - 2) + 'l-5 -8h10z' }); chart.flagAt = first; base.append(chart.flag); }
    }
    Object.assign(chart, { x: x, reveal: reveal, head: head, numbers: numbers, waits: waits, width: width, unit: unit });
  }

  function partsOf(result, id) {
    const parts = [];
    result.steps.slice(0, result.total).forEach(step => {
      const type = step.running === id ? 'run' : step.queue.includes(id) || step.next === id ? 'wait' : null;
      const tail = parts[parts.length - 1];
      if (type === null) return;
      if (tail && tail.type === type && tail.end === step.time) tail.end++;
      else parts.push({ type: type, start: step.time, end: step.time + 1 });
    });
    return parts;
  }
  const runningAt = (result, time) => (time < result.total ? result.steps[time].running : null);
  function firstDifference() {
    for (let time = 0; time < lastTime(); time++) if (runningAt(main, time) !== runningAt(side, time)) return time;
    return -1;
  }

  function paintChart(chart) {
    const result = chart.result;
    const time = Math.min(state.time, result.total);
    const at = Math.floor(time + 1e-6);
    const px = chart.x(time);
    chart.reveal.setAttribute('width', px);
    if (chart.flag) chart.flag.setAttribute('visibility', state.begun && state.time > chart.flagAt ? 'visible' : 'hidden');
    for (const [mark, label] of chart.numbers) label.classList.toggle('off', mark > time + 1e-6);
    for (const wait of chart.waits) {
      const from = chart.x(wait.part.start);
      const to = chart.x(clamp(time, wait.part.start, wait.part.end));
      const count = Math.floor(clamp(time, wait.part.start, wait.part.end) - wait.part.start + 1e-6);
      const text = to - from > chart.unit * 4.4 ? '等' + count + '秒' : to - from > chart.unit * 1.9 ? String(count) : '';
      const wide = text.length * chart.unit * .72 + 8;
      wait.text.textContent = text;
      wait.text.setAttribute('x', (from + to) / 2);
      wait.plate.setAttribute('x', (from + to) / 2 - wide / 2);
      wait.plate.setAttribute('width', text ? wide : 0);
    }
    const [line, tag, text] = chart.head.children;
    line.setAttribute('x1', px);
    line.setAttribute('x2', px);
    text.textContent = '第' + at + '秒';
    const wide = chart.unit * (2.5 + String(at).length * .58);
    const middle = clamp(px, wide / 2, chart.width - wide / 2);
    tag.setAttribute('width', wide);
    tag.setAttribute('x', middle - wide / 2);
    text.setAttribute('x', middle);
    chart.track.setAttribute('aria-valuemax', lastTime());
    chart.track.setAttribute('aria-valuenow', at);
    const ended = time >= result.total - 1e-6 && !result.pending;
    if (side) {
      showFacts(chart, at, ended);
      return;
    }
    for (const row of result.rows) {
      const done = row.finish !== undefined && row.finish <= time + 1e-6;
      const begin = result.steps.find(step => step.running === row.id);
      chart.columns.forEach((key, i) => {
        const node = chart.cells[row.id][i];
        const value = key === 'waiting' ? waitedBy(result, row.id, at) : done || (key === 'response' && begin && begin.time <= time) ? row[key] : '–';
        node.textContent = key === 'waiting' && !state.detail ? value + '秒' : value;
        node.classList.toggle('open', key === 'waiting' && !done);
      });
    }
  }

  function showFacts(chart, at, ended) {
    const waits = state.jobs.map(job => nameOf(job.id) + '等' + waitedBy(chart.result, job.id, at));
    chart.facts.replaceChildren(el('span', {}, waits.join('，')), ended ? el('b', {}, '平均等' + trim(chart.result.avgWaiting) + '秒') : '');
  }

  const STATES = [['fresh', '還沒到', 26], ['ready', '排隊', 98], ['run', '執行', 178], ['done', '做完', 250]];
  function paintCard() {
    if (card.hidden) return;
    if (stage.hidden) { card.hidden = true; return; }
    const id = card.dataset.id;
    const step = state.begun ? main.steps[Math.min(Math.floor(state.time + 1e-6), main.total)] : before();
    const job = state.jobs.find(item => item.id === id);
    const where = whereIs(job, step, step.time);
    const did = job.burst - step.left[id];
    const map = svg('svg', { viewBox: '0 0 276 66', class: 'states', 'aria-hidden': 'true' },
      svg('path', { d: 'M52 22h17M125 16h23M153 28h-23M205 22h16', class: 'way' }),
      svg('path', { d: 'M74 22l-7 -4v8zM153 16l-7 -4v8zM124 28l7 -4v8zM226 22l-7 -4v8z', class: 'tip' }),
      ...STATES.flatMap(([key, name, x]) => [svg('rect', { x: x - 24, y: 8, width: 50, height: 28, rx: 7, class: key === where ? 'here' : '' }), svg('text', { x: x + 1, y: 22, class: key === where ? 'here' : '' }, name)]),
      ...[['New', 27], ['Ready', 99], ['Running', 179], ['Terminated', 249]].map(([name, x]) => svg('text', { x: x, y: 51, class: 'term' }, name)));
    const kept = where === 'run' ? 'CPU正在用' : did > 0 && where !== 'done' ? '存在這裡，等下次放回CPU' : '還沒用到';
    const lines = [['PID', id.slice(1)], ['程式計數器', where === 'done' ? '跑到最後了' : '下一個做第' + (did + 1) + '秒的部分'], ['CPU暫存器', where === 'done' ? '不用留了' : kept], ['排程資訊', '第' + job.arrival + '秒到，還剩' + step.left[id] + '秒']];
    card.replaceChildren(el('button', { class: 'shut', 'aria-label': '關閉', onclick: () => { card.hidden = true; } }, icon('close')),
      el('h3', {}, nameOf(id) + '（' + id + '）的PCB', el('small', {}, '作業系統替每個工作記的一張卡')), map,
      el('dl', {}, lines.map(line => el('div', {}, el('dt', {}, line[0]), el('dd', {}, line[1])))),
      el('p', {}, '換人之前先把進度存進來，輪到它再放回CPU，這就是Context Switch。'),
      el('p', { class: 'aside' }, '這是簡化過的PCB。模擬器另外幫你算：已經等了' + waitedBy(main, id, step.time) + '秒。'));
    card.style.top = stage.offsetTop + stage.offsetHeight + 6 + 'px';
  }

  let asked = null;
  function tellNow(first, second) {
    const title = withNames(first);
    const why = withNames(second);
    if (asked) { asked.add(title + '|' + why); return; }
    if (sayTitle.textContent !== title) sayTitle.textContent = title;
    if (sayWhy.textContent !== why) sayWhy.textContent = why;
  }
  const doing = (result, time) => {
    if (time >= result.total) return '做完了';
    const step = result.steps[time];
    return step.running ? '在做' + step.running : step.next ? '正在換成' + step.next : '空著';
  };
  function reasonFor(result, at, algo) {
    const step = result.steps[Math.min(at, result.total)];
    const pick = step.events.find(event => event.type === 'pick');
    return pick ? explainPick(pick, step, setupOf(algo)) : '';
  }
  function compareWords(at) {
    const first = firstDifference();
    const [a, b] = [ALGO_INFO[state.algo].plain, ALGO_INFO[state.other].plain];
    if (!state.begun) return tellNow(a + '和' + b + '，誰等得比較少？', '按播放，兩邊會同時開始。');
    if (first < 0) return tellNow('兩種排法一模一樣', '這組工作看不出差別，換一組數字試試看。');
    if (at >= lastTime()) {
      const [x, y] = [main.avgWaiting, side.avgWaiting];
      return tellNow(Math.abs(x - y) < 1e-9 ? '平均等的時間一樣，都是' + trim(x) + '秒' : (x < y ? a : b) + '等得比較少，平均差' + trim(Math.abs(x - y)) + '秒', '從第' + first + '秒開始不一樣：上面' + doing(main, first) + '，下面' + doing(side, first) + '。');
    }
    if (at < first) return tellNow('到目前為止都一樣', '再往下走，第' + first + '秒開始不一樣。');
    if (at === first) return tellNow('從第' + first + '秒開始不一樣，上面' + doing(main, at) + '，下面' + doing(side, at), [['上面：', main, state.algo], ['下面：', side, state.other]].map(([where, result, algo]) => { const why = reasonFor(result, at, algo); return why ? where + why : ''; }).join(''));
    const total = result => state.jobs.reduce((all, job) => all + waitedBy(result, job.id, Math.min(at, result.total)), 0);
    return tellNow(doing(main, at) === doing(side, at) ? '兩邊都' + doing(main, at) : '上面' + doing(main, at) + '，下面' + doing(side, at), '到這裡，上面一共等了' + total(main) + '秒，下面一共等了' + total(side) + '秒。');
  }

  function steady() {
    const key = [say.clientWidth, parseFloat(getComputedStyle(say).fontSize), address(), state.picks.join('')].join();
    if (say.dataset.key === key) return;
    say.dataset.key = key;
    asked = new Set();
    const kept = [state.begun, state.time];
    state.begun = false;
    tellStep(0);
    state.begun = true;
    for (const time of side ? Array.from({ length: axisEnd() + 1 }, (_, i) => i) : [...eventTimes(), lastTime()]) { state.time = time; tellStep(Math.min(Math.floor(time + 1e-6), main.total)); }
    [state.begun, state.time] = kept;
    const lines = [...asked].map(text => text.split('|')).sort((a, b) => b[0].length * 1.5 + b[1].length - a[0].length * 1.5 - a[1].length).slice(0, 40);
    asked = null;
    const ruler = el('div', { class: 'say ruler', style: 'width:' + say.clientWidth + 'px' });
    show.append(ruler);
    say.style.minHeight = '';
    let high = 0;
    for (const [title, why] of lines) { ruler.replaceChildren(el('b', {}, title), el('span', {}, why)); high = Math.max(high, ruler.offsetHeight); }
    ruler.remove();
    if (high > parseFloat(getComputedStyle(say).minHeight)) say.style.minHeight = high + 'px';
  }

  const before = () => ({ time: 0, running: null, next: null, queue: state.jobs.filter(job => job.arrival === 0).map(job => job.id), left: main.steps[0].left, events: [] });
  function paint() {
    const at = Math.min(Math.floor(state.time + 1e-6), main.total);
    const step = state.begun ? main.steps[at] : before();
    charts.forEach(paintChart);
    if (!side && seats) paintStage(step, state.time);
    tellStep(at);
    paintSum(at);
    paintCard();
    const over = state.time >= lastTime() && !main.pending;
    playButton.replaceChildren(icon(state.playing ? 'pause' : over ? 'restart' : 'play'), state.playing ? '暫停' : over ? (state.compact ? '重播' : '再看一次') : '播放');
    playButton.disabled = deciding();
    backButton.disabled = !state.begun;
    nextButton.disabled = deciding() || over;
    undo.disabled = state.picks.length === 0;
    const now = Math.floor(state.time + 1e-6);
    clock.textContent = state.compact ? now + '／' + axisEnd() + '秒' : '第' + now + '秒，共' + axisEnd() + '秒';
    clock.setAttribute('aria-label', '第' + now + '秒，共' + axisEnd() + '秒');
  }
  function tellStep(at) {
    if (side) compareWords(Math.floor(state.time + 1e-6));
    else if (deciding()) {
      const now = main.pending.running;
      const came = main.pending.options.filter(id => id !== now && state.jobs.find(job => job.id === id).arrival === main.pending.time);
      tellNow(now ? joinIds(came) + '到了，要換人嗎？' : 'CPU空出來了，下一個做誰？', now ? '點' + now + '讓它繼續，或點別人插隊。' : '點一個排隊中的工作。');
    } else if (!state.begun) {
      const example = EXAMPLES[state.example];
      tellNow(example && example.algo === state.algo ? example.ask : ALGO_INFO[state.algo].ask, state.algo === 'MANUAL' ? '按播放，輪到你決定的時候會停下來。' : '先猜猜看，再按播放。');
    } else {
      let index = at;
      while (index > 0 && main.steps[index].events.length === 0) index--;
      const words = explainStep(main, index, setupOf(state.algo));
      tellNow(words.title, words.why);
    }
  }

  function paintSum(at) {
    const ended = state.time >= lastTime() && !main.pending;
    const key = [ended, side !== null, state.detail, state.compact, state.algo, state.other, ended ? '' : at].join();
    if (sum.dataset.key === key && !ended) return;
    if (ended && sum.dataset.key === key) return;
    sum.dataset.key = key;
    if (side) {
      const both = [state.algo, state.other];
      const third = ALGOS.find(algo => !both.includes(algo));
      sum.replaceChildren(...(ended ? [el('button', { class: 'small', onclick: () => chooseAlgo('MANUAL') }, '換我自己排'), el('button', { class: 'small', onclick: () => compareWith(third) }, '改跟「' + ALGO_INFO[third].plain + '」比'), el('button', { class: 'small', onclick: () => loadExample((Math.max(0, state.example) + 1) % EXAMPLES.length) }, '換一題')] : []));
      return;
    }
    const waits = main.rows.map(row => waitedBy(main, row.id, at));
    const toggle = el('button', { class: 'link', onclick: () => { state.detail = !state.detail; buildCharts(); layout(); } }, state.detail ? '只看等待' : '看全部數字');
    const rival = state.algo === 'SJF' ? 'FCFS' : 'SJF';
    const versusButton = state.algo === 'MANUAL' ? '' : el('button', { class: 'small', onclick: () => { state.other = rival; restart(); } }, '跟「' + ALGO_INFO[rival].plain + '」比');
    if (!ended) { sum.replaceChildren(el('span', {}, '目前一共等了' + waits.reduce((a, b) => a + b, 0) + '秒'), versusButton, state.compact ? '' : toggle); return; }
    const list = ALGOS.map(algo => ({ algo: algo, value: simulateSchedule(state.jobs, setupOf(algo)).avgWaiting }));
    const best = list.filter(item => item.algo !== state.algo).sort((a, b) => a.value - b.value)[0];
    const parts = [el('b', {}, '平均等' + trim(main.avgWaiting) + '秒'), el('span', { class: 'formula' }, '（' + waits.join('＋') + '）÷' + waits.length)];
    if (state.detail && !state.compact) parts.push(el('span', { class: 'formula' }, '周轉（Turnaround）＝完成－到達，等待＝周轉－執行，也就是排隊等CPU的時間，回應＝第一次開始－到達'));
    if (state.algo === 'MANUAL') parts.push(el('span', { class: 'scores' }, list.map(item => el('span', {}, ALGO_INFO[item.algo].plain + trim(item.value)))));
    else if (best.value < main.avgWaiting - 1e-9) parts.push(el('button', { class: 'small', onclick: () => compareWith(best.algo) }, '跟「' + ALGO_INFO[best.algo].plain + '」比，它只要' + trim(best.value) + '秒'));
    else parts.push(el('button', { class: 'small', onclick: () => chooseAlgo('MANUAL') }, '換我自己排'));
    if (!state.compact) parts.push(toggle);
    sum.replaceChildren(...parts);
  }

  function layout() {
    if (!root.isConnected || root.clientWidth === 0) return;
    const compact = root.clientWidth < 760;
    if (compact !== state.compact) { state.compact = compact; root.classList.toggle('compact', compact); buildCharts(); }
    root.classList.toggle('compact', compact);
    seats = stage.hidden ? null : measureStage();
    const unit = parseFloat(getComputedStyle(root).fontSize);
    if (seats) {
      const cols = compact ? 8 : 6;
      const tall = Math.max(...state.jobs.map(job => (job.burst <= 30 ? Math.ceil(job.burst / cols) : 1)));
      const high = root.parentElement.clientHeight;
      const cell = Math.min(compact ? 9 : high > 860 ? 15 : high > 700 ? 13 : 11, Math.floor((seats.wide - 16) / cols));
      const token = (compact ? 3.5 : 3.7) * unit + tall * cell;
      seats.row = token + (compact ? 1.35 : .5) * unit;
      const height = compact ? seats.line + seats.rows * seats.row : seats.top + Math.max(token, 7 * unit, Math.min(3, state.jobs.filter(job => job.arrival > 0).length) * 1.72 * unit);
      stage.classList.toggle('crowded', seats.wide < 5.7 * unit);
      stage.style.height = height + 'px';
      stage.style.setProperty('--cell', cell - 1.5 + 'px');
      stage.style.setProperty('--thin', compact ? Math.floor((seats.slim - 8) / cols * 2) / 2 - 1.5 + 'px' : '');
      stage.style.setProperty('--token', token + 'px');
      for (const job of state.jobs) tokenNodes[job.id].children[1].style.setProperty('--cols', Math.min(cols, job.burst));
      chip.style.width = compact ? seats.wide + seats.edge * 2 + 'px' : '';
      chip.style.height = compact ? token + seats.edge * 2 + 'px' : '';
    }
    steady();
    const gap = parseFloat(getComputedStyle(show).rowGap) || 0;
    const tail = compact ? unit * 4.4 : sum.offsetHeight;
    const used = [say, stage, transport].filter(node => !node.hidden).reduce((all, node) => all + node.offsetHeight + gap, 0) + tail + gap;
    const room = (compact ? innerHeight - show.offsetTop - root.parentElement.getBoundingClientRect().top - unit * .7 : show.clientHeight - unit * 2.3) - used - unit * 5.9;
    const rowHeight = Math.floor(clamp(room / Math.max(1, state.jobs.length), unit * (compact ? 1.8 : 1.45), unit * (compact ? 2.5 : 2.7)));
    show.style.paddingBottom = compact ? transport.offsetHeight + unit + 'px' : '';
    if (side) for (const chart of charts) { chart.facts.style.minHeight = ''; showFacts(chart, chart.result.total, true); chart.facts.style.minHeight = chart.facts.offsetHeight + 'px'; }
    charts.forEach(chart => drawChart(chart, rowHeight));
    paint();
  }

  function togglePlay() {
    if (deciding()) return;
    if (!state.playing && state.time >= lastTime()) { state.time = 0; state.picks = []; compute(); buildCharts(); layout(); }
    state.begun = true;
    state.playing = !state.playing;
    state.glide = null;
    state.hold = state.time === 0 ? 900 : 0;
    if (state.playing && state.compact) { if (state.open) openBench(false); root.parentElement.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); }
    paint();
  }
  function jump(direction) {
    const from = state.glide === null ? state.time : state.glide;
    const times = eventTimes();
    const target = direction > 0 ? times.find(time => time > from + 1e-6) : times.slice().reverse().find(time => time < from - 1e-6);
    state.playing = false;
    if (direction > 0 && !state.begun) { state.begun = true; paint(); return; }
    if (direction < 0 && from < 1e-6) state.begun = false;
    if (target === undefined) { paint(); return; }
    state.glide = target;
    if (calm()) { state.time = target; state.glide = null; }
    paint();
  }
  function nudge(amount) {
    Object.assign(state, { begun: true, playing: false, glide: null, time: clamp(Math.round(state.time) + amount, 0, lastTime()) });
    paint();
  }
  function tick(ms) {
    if (state.glide !== null) {
      const gap = state.glide - state.time;
      const stride = Math.max(Math.abs(gap) * (1 - Math.exp(-ms / 110)), ms / 1000 * 6);
      if (Math.abs(gap) <= stride) { state.time = state.glide; state.glide = null; } else state.time += Math.sign(gap) * stride;
      paint();
      return;
    }
    if (!state.playing) return;
    if (deciding()) { state.playing = false; paint(); return; }
    if (state.hold > 0) { state.hold -= ms * Math.max(1, state.speed * .8); return; }
    const from = state.time;
    const rate = Math.max(3, lastTime() / 22) * state.speed;
    const stop = eventTimes().find(time => time > from + 1e-6);
    state.time = Math.min(from + ms / 1000 * rate, stop === undefined ? lastTime() : stop);
    if (stop !== undefined && state.time === stop) {
      state.hold = 1500;
      if (state.time >= lastTime()) state.playing = false;
    }
    paint();
  }
  function key(event) {
    if (event.key === 'ArrowRight') { if (event.shiftKey) nudge(1); else jump(1); return true; }
    if (event.key === 'ArrowLeft') { if (event.shiftKey) nudge(-1); else jump(-1); return true; }
    if (event.key === ' ' && event.target.tagName !== 'BUTTON') { togglePlay(); return true; }
    if ('12345'.includes(event.key)) { rules[Number(event.key) - 1].firstChild.click(); return true; }
    return false;
  }

  new ResizeObserver(() => layout()).observe(root);
  refresh();
  return { layout: layout, tick: tick, key: key, state: state, address: address, load: load, refresh: refresh, results: () => [main, side] };
}
