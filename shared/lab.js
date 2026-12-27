/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
function stepper(label, get, set, low, high) {
  const input = el('input', { type: 'number', min: low, max: high, 'aria-label': label, onchange: () => commit(Number(input.value)) });
  const commit = value => { const next = clamp(Math.round(value) || low, low, high); input.value = next; if (next !== get()) set(next); };
  const node = el('div', { class: 'stepper' }, el('span', {}, label), el('button', { 'aria-label': label + '，減1', onclick: () => commit(get() - 1) }, '−'), input, el('button', { 'aria-label': label + '，加1', onclick: () => commit(get() + 1) }, '＋'));
  return { node: node, show: () => { input.value = get(); } };
}

const SPEEDS = [[.5, '慢一點'], [1, '正常速度'], [2, '快一點'], [4, '很快']];
function playbar(acts, ...extra) {
  const play = el('button', { class: 'play', onclick: acts.toggle });
  const back = el('button', { class: 'small', title: '左右鍵也可以', onclick: () => acts.move(-1) }, icon('back'), '上一步');
  const next = el('button', { class: 'small', title: '左右鍵也可以', onclick: () => acts.move(1) }, icon('next'), '下一步');
  const speed = el('select', { 'aria-label': '速度', onchange: () => acts.speed(Number(speed.value)) }, SPEEDS.map(item => el('option', { value: item[0], selected: item[0] === 1 }, item[1])));
  const clock = el('output', { class: 'clock' });
  const node = el('div', { class: 'transport' }, play, back, next, extra, speed, clock);
  return { node: node, show: now => {
    play.replaceChildren(icon(now.playing ? 'pause' : now.over ? 'restart' : 'play'), now.playing ? '暫停' : now.over ? '再看一次' : now.label || '播放');
    play.disabled = Boolean(now.stuck);
    back.disabled = now.at <= 0;
    next.disabled = Boolean(now.stuck) || Boolean(now.last) || now.over;
    clock.textContent = now.text;
  } };
}

const section = (number, title, side, ...rest) => el('section', {}, el('h2', {}, el('i', {}, String(number)), title, side), rest);
const choices = (name, list, pick) => el('div', { class: 'rules', role: 'radiogroup', 'aria-label': name }, list.map(item => el('div', { class: 'rule', 'data-algo': item.key },
  el('button', { role: 'radio', onclick: () => pick(item.key) }, el('i'), el('b', {}, item.plain), el('small', {}, item.term)),
  el('div', { class: 'rule-more' }, el('p', {}, item.rule)))));
function markChoice(node, key) {
  for (const item of node.children) {
    item.classList.toggle('on', item.dataset.algo === key);
    item.firstChild.setAttribute('aria-checked', item.dataset.algo === key);
  }
}
function foldBench(root, bench) {
  const node = el('button', { class: 'brief', 'aria-expanded': false, onclick: () => open(!root.classList.contains('open')) }, el('span'), el('b', {}, '改題目'));
  const open = value => { root.classList.toggle('open', value); node.setAttribute('aria-expanded', value); node.lastChild.textContent = value ? '收起來' : '改題目'; };
  root.append(node, bench);
  return { say: text => { node.firstChild.textContent = text; }, open: open };
}
function saveAddress(text) {
  try { history.replaceState(history.state, '', location.pathname + text); } catch (error) { return; }
}

const LAB_NAMES = { cpu: 'CPU排程', sync: '程序同步', lock: '死結', page: '頁面置換', stream: '影片緩衝' };
const labs = {};
function mountLab(name) {
  const fresh = !labs[name];
  if (!labs[name]) labs[name] = { cpu: () => mountSchedule($('#lab-cpu')), sync: () => mountSync($('#lab-sync')), lock: () => mountLocks($('#lab-lock')), page: () => mountPaging($('#lab-page')), stream: () => mountBuffer($('#lab-stream')) }[name]();
  if (fresh) $('#lab-' + name + ' .bench').append(el('a', { class: 'rights', href: (window.ROOT || '') + 'index.html?about=rights', onclick: event => { if (!$('#about')) return; event.preventDefault(); openAbout('rights'); } }, '© 2026 guogeng-lo　素材與授權'));
  labs[name].layout();
  return labs[name];
}

function startLab(name) {
  const lab = mountLab(name);
  let before = performance.now();
  const fit = () => document.body.classList.toggle('narrow', innerWidth < 760 || innerWidth / innerHeight < .9);
  const loop = now => { requestAnimationFrame(loop); lab.tick(clamp(now - before, 0, 60)); before = now; };
  addEventListener('resize', fit);
  addEventListener('keydown', event => { if (!event.target.closest('input, select, textarea') && lab.key(event)) event.preventDefault(); });
  fit();
  requestAnimationFrame(loop);
}
