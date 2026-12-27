/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const DEADLOCK_RULES = [
  { key: 'own', plain: '沒有規定', term: '', rule: '照自己的順序拿，拿不到就拿著手上的等。' },
  { key: 'same', plain: '都先拿號碼小的', term: '預防', rule: '大家照一樣的順序拿，就圍不成一圈（拿掉Circular Wait）。' },
  { key: 'all', plain: '兩把一次拿齊', term: '預防', rule: '少一把就一把都不拿，不會拿著一把等另一把（拿掉Hold and Wait）。' },
  { key: 'back', plain: '拿不到就先放回去', term: '預防', rule: '第二把拿不到，就自己放回第一把，等一下再試（也是拿掉Hold and Wait）。要是每次都一起重試，都在動卻都沒做完，叫活鎖（Livelock）。' },
  { key: 'bank', plain: '給之前先算', term: '避免', rule: '先算給了之後還找不找得到一種順序讓大家都做完，找得到才給。銀行家演算法就是這個想法。' },
  { key: 'watch', plain: '卡住了再退回', term: '偵測、復原', rule: '有人要等的時候，就檢查有沒有圍成一圈。有的話，讓其中一個人放棄，把做到一半的改回原樣，再放掉手上的鎖重來。沒辦法改回原樣的，就不能這樣做，硬把鎖搶走資料會壞掉。' }
];

function mountLocks(root) {
  const state = Object.assign({ people: 2, flips: [0, 0, 0, 0], rule: 'own', order: [], at: 0, playing: false, speed: 1, hold: 0 }, fromAddress() || {});
  let steps = [];
  let facts = null;

  function plansOf(people, flips) { return Array.from({ length: people }, (_, i) => (flips[i] ? [(i + 1) % people, i] : [i, (i + 1) % people])); }
  const options = () => ({ rule: state.rule, plans: plansOf(state.people, state.flips) });
  function fromAddress() {
    const query = new URLSearchParams(location.search);
    if (query.has('lab') ? query.get('lab') !== 'lock' : !query.has('flip') && !query.has('rule')) return null;
    const people = Number(query.get('n')) || 2, rule = query.get('rule') || 'own';
    if (!Number.isInteger(people) || people < 2 || people > 4 || !LOCK_RULES.includes(rule)) return null;
    const flips = [0, 1, 2, 3].map(i => Number((query.get('flip') || '')[i] === '1'));
    const order = (query.get('order') || '').slice(0, 60).split('').map(Number);
    return { people: people, flips: flips, rule: rule, order: replayLocks({ rule: rule, plans: plansOf(people, flips) }, order).error === null ? order : [] };
  }
  function address() { return '?lab=lock&rule=' + state.rule + '&n=' + state.people + '&flip=' + state.flips.slice(0, state.people).join('') + (state.order.length ? '&order=' + state.order.join('') : ''); }

  const lockName = lock => lock + 1 + '號鎖';
  const brief = locks => locks.map(lock => lock + 1 + '號').join('、');
  const list = ids => ids.map(threadName).join('、');

  const people = stepper('幾個執行緒', () => state.people, value => change({ people: value }), 2, 4);
  const rows = el('div', { class: 'wants' });
  const rules = choices('有什麼規定', DEADLOCK_RULES, rule => change({ rule: rule }));
  const bench = el('div', { class: 'bench' },
    section(1, '誰要拿哪兩把', null, people.node, rows, el('p', { class: 'hint' }, '兩把都拿到才能做事，做完就還。')),
    section(2, '有什麼規定', null, rules),
    section(3, '誰先做', null, el('p', { class: 'hint' }, '自己點右邊的執行緒，一次做一步。不想點也可以直接排好：'), el('div', { class: 'plans' }, SYNC_PLANS.map(plan => el('button', { class: 'small', onclick: () => arrange(plan.key) }, plan.plain)))));
  const fold = foldBench(root, bench);

  const sayTitle = el('b');
  const sayWhy = el('span');
  const say = el('div', { class: 'say', 'aria-live': 'polite' }, sayTitle, sayWhy);
  const web = el('div', { class: 'web' });
  const cards = el('div', { class: 'threads' });
  const history = el('div', { class: 'history', tabindex: 0, role: 'group', 'aria-label': '每一步的紀錄' });
  const sum = el('div', { class: 'sum' });
  const reset = el('button', { class: 'small', onclick: () => change({}) }, '重來');
  const bar = playbar({ toggle: toggle, move: move, speed: value => { state.speed = value; } }, reset);
  root.append(el('div', { class: 'show' }, say, el('div', { class: 'share locks' }, web, cards), sum, history, bar.node));

  const now = () => steps[state.at].state;
  const over = () => isLocksDone(now()) || isLocksStuck(now());

  function change(setup) {
    Object.assign(state, { order: [], at: 0, playing: false, hold: 0 }, setup);
    refresh();
  }
  function load(setup) { change(setup); }
  function refresh() {
    steps = replayLocks(options(), state.order).steps;
    facts = exploreLocks(options());
    state.at = clamp(state.at, 0, steps.length - 1);
    people.show();
    markChoice(rules, state.rule);
    fold.say(state.people + '個執行緒，' + DEADLOCK_RULES.find(item => item.key === state.rule).plain);
    rows.replaceChildren(...plansOf(state.people, state.flips).map((plan, i) => el('p', {}, el('b', { class: 'who' + (i + 1) }, threadName(i + 1)), '先' + lockName(plan[0]) + '，再' + lockName(plan[1]),
      el('button', { class: 'small', 'aria-label': threadName(i + 1) + '的順序對調', onclick: () => change({ flips: state.flips.map((flip, k) => (k === i ? 1 - flip : flip)) }) }, '對調'))));
    buildCards();
    buildHistory();
    saveAddress(address());
    layout();
  }
  function arrange(kind, from = 0) {
    const order = state.order.slice(0, from);
    let point = replayLocks(options(), order).steps[from].state;
    let last = 0;
    while (!isLocksDone(point) && !isLocksStuck(point) && order.length < 60) {
      const can = point.threads.filter(thread => canStepLocks(point, thread.id)).map(thread => thread.id);
      let id = can[0];
      if (kind === 'turns') id = can.find(item => item > last) || can[0];
      if (kind === 'whole') id = can.includes(last) ? last : can[0];
      if (kind === 'random') id = can[Math.floor(Math.random() * can.length)];
      order.push(id);
      last = id;
      point = stepLocks(point, id).state;
    }
    Object.assign(state, { order: order, at: from, playing: true, hold: 500 });
    if (root.classList.contains('open')) fold.open(false);
    refresh();
  }
  function again(rule) {
    const wish = state.order.slice();
    const order = [];
    state.rule = rule;
    let point = createLocks(options());
    while (!isLocksDone(point) && !isLocksStuck(point) && order.length < 60) {
      const index = wish.findIndex(id => canStepLocks(point, id));
      const id = index >= 0 ? wish.splice(index, 1)[0] : point.threads.find(thread => canStepLocks(point, thread.id)).id;
      order.push(id);
      point = stepLocks(point, id).state;
    }
    Object.assign(state, { order: order, at: 0, playing: true, hold: 700 });
    refresh();
  }

  const nameStep = step => (step.operation === 'WORK' ? '做事' : '拿' + brief(step.locks));
  let cardNodes = [];
  function buildCards() {
    const first = createLocks(options());
    cardNodes = first.threads.map(thread => {
      const names = [];
      for (let pc = 0; nextLockStep(Object.assign({}, first, { threads: first.threads.map(item => Object.assign({}, item, { pc: pc })) }), thread.id); pc++) names.push(nameStep(nextLockStep(Object.assign({}, first, { threads: first.threads.map(item => Object.assign({}, item, { pc: pc })) }), thread.id)));
      const hand = el('b');
      const button = el('button', { onclick: () => press(thread.id) });
      const listNode = el('ol', {}, names.map(name => el('li', {}, name)));
      return { node: el('div', { class: 'thread t' + thread.id }, el('h3', {}, '執行緒' + threadName(thread.id)), el('p', { class: 'holding' }, '手上', hand), listNode, button), hand: hand, list: listNode, button: button };
    });
    cards.style.setProperty('--n', state.people);
    cards.replaceChildren(...cardNodes.map(card => card.node));
  }
  function doing(event) {
    if (event.operation === 'WORK') return '做事，還鎖';
    const name = '拿' + event.locks.map(lockName).join('和');
    return { got: name, wait: '要' + name + '，在等', back: '拿不到' + lockName(event.locks[0]) + '，放回去', recover: '圍成一圈，退回起點' }[event.result];
  }
  function buildHistory() {
    const columns = Array.from({ length: state.people }, (_, lock) => lock);
    const row = (step, i) => el('tr', { 'data-at': i, onclick: () => { state.playing = false; go(i); } }, el('td', {}, el('button', { 'aria-label': '看第' + i + '步' }, String(i))), el('td', { class: step.event ? 'who' + step.event.thread : '' }, step.event ? threadName(step.event.thread) : ''), el('td', {}, step.event ? doing(step.event) : '開始'),
      columns.map(lock => { const owner = step.state.owners[lock]; return el('td', { class: owner ? 'who' + owner : '' }, owner ? threadName(owner) : '–'); }), el('td', {}, list(step.state.queue) || '–'));
    history.replaceChildren(el('table', {}, el('thead', {}, el('tr', {}, ['第幾步', '誰', '做什麼', ...columns.map(lockName), '在等的'].map(name => el('th', { scope: 'col' }, name)))), el('tbody', {}, steps.map(row))));
  }

  function words(step) {
    const { event } = step;
    const who = threadName(event.thread);
    const has = locksOf(step.state, event.thread);
    const given = event.given.map(item => threadName(item.thread) + '拿到' + item.locks.map(lockName).join('和')).join('，');
    if (event.operation === 'WORK') return [who + '做完了，兩把鎖都還了', given ? '在等的' + given + '。' : '現在誰都可以來拿。'];
    if (event.result === 'got') return has.length === 2 ? [who + '兩把都有了', '下一步就可以做事。'] : [who + '拿到' + lockName(event.locks[0]), '還差' + lockName(nextLockStep(step.state, event.thread).locks[0]) + '。'];
    if (event.result === 'back') return [who + '拿不到' + lockName(event.locks[0]) + '，把' + event.freed.map(lockName).join('和') + '放回去', given ? given + '。' + who + '要從頭再拿。' : who + '等一下從頭再拿。'];
    if (event.result === 'recover') return [list(event.cycle) + '圍成一圈了，讓' + who + '退回起點，放掉' + event.freed.map(lockName).join('和'), (given ? given + '，可以往下做。' : '') + who + '要從頭再拿。'];
    const ring = findWaitCycle(step.state);
    if (event.owner === null) return [lockName(event.locks[0]) + '是空的，可是先不給' + who, '算過了，給了之後就找不到一種順序讓大家都做完，所以請' + who + '先等。'];
    if (event.locks.length > 1) return [who + '要一次拿兩把，現在不齊', '所以一把都不拿，空手等。'];
    return [who + '要' + lockName(event.locks[0]) + '，可是在' + threadName(event.owner) + '那裡', ring.length ? list(ring) + '圍成一圈了，他們不會再動。' : has.length ? who + '拿著' + lockName(has[0]) + '不放，就這樣等。' : who + '手上沒有鎖，空手等。'];
  }
  function tell(title, why) {
    if (sayTitle.textContent !== title) sayTitle.textContent = title;
    if (sayWhy.textContent !== why) sayWhy.textContent = why;
  }

  function paint() {
    const current = now();
    const step = steps[state.at];
    const ring = findWaitCycle(current);
    if (state.at === 0) tell(state.people + '個執行緒，每個都要拿到兩把鎖', '點一個執行緒，它就做下一步。試試看能不能讓他們全部卡住。');
    else if (isLocksStuck(current)) tell(ring.map((id, i) => threadName(id) + '等' + threadName(ring[(i + 1) % ring.length])).join('，') + '，圍成一圈', '沒有人能動了，這就是死結（Deadlock）。再等下去也不會好。');
    else if (isLocksDone(current)) tell('每個都做完了，沒有卡住', facts.stuck ? '這次剛好沒事。換個順序就不一定了。' : '照這樣拿，不管怎麼點都不會卡住。');
    else tell(...words(step));
    cardNodes.forEach((card, k) => {
      const thread = current.threads[k];
      const wanted = nextLockStep(current, thread.id);
      card.hand.textContent = brief(locksOf(current, thread.id)) || '沒有鎖';
      [...card.list.children].forEach((item, i) => { item.className = i < thread.pc ? 'past' : i === thread.pc ? 'next' : ''; });
      card.node.classList.toggle('now', Boolean(step.event && step.event.thread === thread.id));
      card.button.disabled = !canStepLocks(current, thread.id);
      card.button.textContent = thread.waiting ? '在等' + brief(wanted.locks) : wanted ? threadName(thread.id) + '：' + nameStep(wanted) : '做完了';
    });
    drawWeb(current, ring);
    paintSum(current);
    [...history.querySelectorAll('tbody tr')].forEach((row, i) => { row.className = i === state.at ? 'now' : i > state.at ? 'later' : ''; if (i === state.at) history.scrollTop = Math.max(0, row.offsetTop - history.clientHeight * .6); });
    bar.show({ playing: state.playing, over: over(), at: state.at, last: state.at === steps.length - 1, label: state.at === steps.length - 1 ? '自動做完' : '播放', text: '第' + state.at + '步' });
  }
  function paintSum(current) {
    const parts = [];
    const try_ = rule => el('button', { class: 'small', onclick: () => again(rule) }, '換成「' + DEADLOCK_RULES.find(item => item.key === rule).plain + '」再跑一次');
    if (isLocksStuck(current)) parts.push(try_('same'), try_('watch'));
    else if (isLocksDone(current) && state.rule !== 'own') parts.push(try_('own'));
    if (over()) parts.push(el('span', { class: 'formula' }, facts.loops ? '這個規定可能一直拿了又放，走法數不完，但不會全部卡住。' : '全部有' + facts.orders + '種走法，' + (facts.stuckOrders ? facts.stuckOrders + '種會卡住。這是走法的數量，不是機率。' : '沒有一種會卡住。')));
    sum.hidden = parts.length === 0;
    sum.replaceChildren(...parts);
  }

  function drawWeb(current, ring) {
    const n = state.people, width = 330, height = 252, cx = width / 2, cy = height / 2;
    const spot = k => { const angle = -Math.PI / 2 - Math.PI * k / n; return { x: cx + Math.cos(angle) * 128, y: cy + Math.sin(angle) * 92 }; };
    const lockAt = lock => spot(2 * lock), personAt = id => spot(2 * (id - 1) + 1);
    const chart = svg('svg', { viewBox: '0 0 ' + width + ' ' + height, role: 'img', 'aria-label': current.owners.map((owner, lock) => lockName(lock) + (owner ? '在' + threadName(owner) + '那裡' : '沒有人拿')).concat(current.threads.filter(thread => thread.waiting).map(thread => threadName(thread.id) + '在等' + nextLockStep(current, thread.id).locks.map(lockName).join('和'))).join('，') });
    const line = (a, b, kind, from, to) => {
      const far = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / far, uy = (b.y - a.y) / far;
      const x1 = a.x + ux * from, y1 = a.y + uy * from, x2 = b.x - ux * to, y2 = b.y - uy * to;
      chart.append(svg('line', { x1: x1, y1: y1, x2: x2 - (kind.includes('wait') ? ux * 9 : 0), y2: y2 - (kind.includes('wait') ? uy * 9 : 0), class: kind }));
      if (kind.includes('wait')) chart.append(svg('path', { d: 'M' + x2 + ' ' + y2 + 'L' + (x2 - ux * 14 - uy * 7.5) + ' ' + (y2 - uy * 14 + ux * 7.5) + 'L' + (x2 - ux * 14 + uy * 7.5) + ' ' + (y2 - uy * 14 - ux * 7.5) + 'Z', class: 'tip' }));
    };
    current.threads.forEach(thread => {
      const wanted = thread.waiting ? nextLockStep(current, thread.id).locks : [];
      for (const lock of thread.plan) {
        if (current.owners[lock] === thread.id) line(lockAt(lock), personAt(thread.id), 'held h' + thread.id, 24, 26);
        else if (wanted.includes(lock)) line(personAt(thread.id), lockAt(lock), 'wait' + (ring.includes(thread.id) ? ' stuck' : ''), 28, 27);
        else line(personAt(thread.id), lockAt(lock), 'need', 28, 26);
      }
    });
    current.owners.forEach((owner, lock) => { const { x, y } = lockAt(lock); chart.append(svg('rect', { x: x - 28, y: y - 18, width: 56, height: 36, rx: 8, class: 'lock' + (owner ? ' l' + owner : '') }), svg('text', { x: x, y: y + 6, class: 'mid' + (owner ? ' white' : '') }, lock + 1 + '號')); });
    current.threads.forEach(thread => { const { x, y } = personAt(thread.id); chart.append(svg('circle', { cx: x, cy: y, r: 25, class: 'person p' + thread.id }), svg('text', { x: x, y: y + 7, class: 'mid white big' }, threadName(thread.id))); });
    if (ring.length) chart.append(svg('text', { x: cx, y: cy + 7, class: 'mid big' }, '圍成一圈'));
    web.replaceChildren(chart);
  }

  function press(id) {
    if (!canStepLocks(now(), id)) return;
    state.order = state.order.slice(0, state.at).concat(id);
    state.playing = false;
    steps = replayLocks(options(), state.order).steps;
    state.at = steps.length - 1;
    const kept = document.activeElement;
    buildHistory();
    saveAddress(address());
    paint();
    if (kept && kept.isConnected && kept.disabled) { const other = cardNodes.find(card => !card.button.disabled); if (other) other.button.focus({ preventScroll: true }); }
  }
  function go(at) { state.at = clamp(at, 0, steps.length - 1); paint(); }
  function toggle() {
    if (!state.playing && over()) state.at = 0;
    if (state.at === steps.length - 1 && !over()) { arrange('turns', state.at); return; }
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
    state.hold = 1900;
    if (state.at >= steps.length - 1) { state.playing = false; paint(); }
  }
  function key(event) {
    const id = 'abcd'.indexOf(event.key.toLowerCase()) + 1;
    if (event.key.length === 1 && id > 0 && id <= state.people) { press(id); return true; }
    if (event.key === 'ArrowRight') { move(1); return true; }
    if (event.key === 'ArrowLeft') { move(-1); return true; }
    if (event.key === ' ' && event.target.tagName !== 'BUTTON') { toggle(); return true; }
    if (/^[1-6]$/.test(event.key)) { change({ rule: DEADLOCK_RULES[Number(event.key) - 1].key }); return true; }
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
  return { layout: layout, tick: tick, key: key, state: state, address: address, load: load, refresh: refresh, press: press, go: go, arrange: arrange, again: again, steps: () => steps, facts: () => facts };
}
