/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const ABOUT_PARTS = { why: 'making', made: 'making', then: 'making', right: 'making', log: 'making', making: 'making', rights: 'rights' };

function openAbout(part) {
  const page = ABOUT_PARTS[part] || 'making';
  const now = history.state || { mode: 'home', station: null };
  try {
    if (!$('#about').open) history.pushState(Object.assign({}, now, { about: page, before: location.search }), '', '?about=' + page);
    else history.replaceState(Object.assign({}, now, { about: page }), '', '?about=' + page);
  } catch (error) { }
  showAbout(part);
}
function showAbout(part) {
  const page = ABOUT_PARTS[part] || 'making';
  if (!$('#about').open) $('#about').showModal();
  for (const article of all('#story article')) article.hidden = article.id !== page;
  for (const button of all('#pages button')) button.setAttribute('aria-current', button.dataset.to === page);
  $('#parts').hidden = page !== 'making';
  if (page === part || !$('#about-' + part)) $('#story').scrollTo({ top: 0, behavior: 'instant' });
  else jumpTo(part, true);
  markPart();
}
function hideAbout() {
  if ($('#about').open) $('#about').close();
}
function closeAbout() {
  const now = history.state;
  if (now && now.about && now.before !== undefined) { history.back(); return; }
  hideAbout();
  if (location.search.startsWith('?about')) remember('');
}
function jumpTo(part, quick) {
  const story = $('#story');
  const top = $('#about-' + part).getBoundingClientRect().top - story.getBoundingClientRect().top + story.scrollTop;
  story.scrollTo({ top: part === 'why' ? 0 : top, behavior: quick || calm() ? 'instant' : 'smooth' });
}

function markPart() {
  const story = $('#story');
  const edge = story.getBoundingClientRect().top + story.clientHeight * .35;
  const buttons = all('#parts button');
  const ended = story.scrollTop + story.clientHeight >= story.scrollHeight - 4;
  const now = ended ? buttons[buttons.length - 1] : buttons.filter(button => $('#about-' + button.dataset.jump).getBoundingClientRect().top <= edge).pop() || buttons[0];
  for (const button of buttons) button.setAttribute('aria-current', button === now);
}

const film = { now: 23, run: 0 };
function showFrame(value) {
  const frames = all('#open .film img');
  film.now = clamp(value, 0, frames.length - 1);
  const wanted = Math.round(film.now);
  const ready = frames[wanted].complete && frames[wanted].naturalWidth > 0;
  if (ready) frames.forEach((frame, i) => frame.classList.toggle('on', i === wanted));
  $('#open').classList.toggle('apart', wanted === frames.length - 1);
  $('#open input').value = wanted;
  $('#open input').setAttribute('aria-valuetext', wanted === 0 ? '合起來' : wanted === frames.length - 1 ? '全部拆開' : '拆到一半');
}
function pullTo(goal) {
  cancelAnimationFrame(film.run);
  if (calm()) { showFrame(goal); return; }
  let last = performance.now();
  const step = now => {
    const move = (now - last) / 1000 * 15;
    last = now;
    showFrame(film.now + clamp(goal - film.now, -move, move));
    if (film.now !== goal) film.run = requestAnimationFrame(step);
  };
  film.run = requestAnimationFrame(step);
}
function dragFilm(event) {
  if (event.button) return;
  const box = $('#open .film');
  const from = film.now;
  cancelAnimationFrame(film.run);
  fetchFilm();
  box.setPointerCapture(event.pointerId);
  box.classList.add('held');
  const move = to => showFrame(from + (event.clientX - to.clientX) / box.clientWidth * 34);
  const stop = () => { box.classList.remove('held'); box.removeEventListener('pointermove', move); };
  box.addEventListener('pointermove', move);
  for (const type of ['pointerup', 'pointercancel']) box.addEventListener(type, stop, { once: true });
}
function fetchFilm() {
  for (const frame of all('#open img[data-src]')) { frame.src = frame.dataset.src; frame.removeAttribute('data-src'); }
}

const REFERENCE = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1];
const BELADY = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5];
const waitOf = (algo, quantum) => trim(simulateSchedule([24, 3, 3].map((burst, i) => ({ id: 'P' + (i + 1), arrival: 0, burst: burst })), { algo: algo, quantum: quantum, switchCost: 0 }).avgWaiting) + '秒';
const faultsOf = (pages, frames, algo) => simulatePaging(pages, frames, algo).faults + '次';
const SUMS = [
  { title: 'Burst Time是24、3、3，看平均等多久', link: '?lab=cpu&jobs=0-24,0-3,0-3&algo=', rows: [
    ['FCFS', '17秒', () => waitOf('FCFS'), 'FCFS'], ['SJF', '3秒', () => waitOf('SJF'), 'SJF'], ['RR，Quantum=4', '5.67秒', () => waitOf('RR', 4), 'RR&q=4']] },
  { title: '7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1，3格，看Fault幾次', link: '?lab=page&ref=' + REFERENCE.join('-') + '&frames=3&algo=', rows: [
    ['FIFO', '15次', () => faultsOf(REFERENCE, 3, 'FIFO'), 'FIFO'], ['LRU', '12次', () => faultsOf(REFERENCE, 3, 'LRU'), 'LRU'], ['OPT', '9次', () => faultsOf(REFERENCE, 3, 'OPT'), 'OPT']] },
  { title: '1 2 3 4 1 2 5 1 2 3 4 5，FIFO，看Fault幾次', link: '?lab=page&ref=' + BELADY.join('-') + '&algo=FIFO&frames=', rows: [
    ['3格', '9次', () => faultsOf(BELADY, 3, 'FIFO'), '3'], ['4格', '10次', () => faultsOf(BELADY, 4, 'FIFO'), '4']] }
];
function fillSums() {
  const body = $('#sums tbody');
  if (body.firstChild) return;
  for (const group of SUMS) group.rows.forEach((row, i) => body.append(el('tr', { class: i ? '' : 'first' },
    i ? null : el('th', { rowspan: group.rows.length, scope: 'rowgroup' }, group.title),
    el('td', {}, row[0]), el('td', {}, row[1]), el('td', {}, row[2]()),
    el('td', {}, el('a', { href: group.link + row[3], target: '_blank', 'aria-label': '打開這一題：' + group.title + '，' + row[0] }, '打開', el('span', {}, '這一題'))))));
}

function readFile(event) {
  const text = $('#' + event.currentTarget.dataset.file);
  if (!text) return;
  event.preventDefault();
  window.open(URL.createObjectURL(new Blob([text.content.textContent.trim()], { type: 'text/plain;charset=utf-8' })), '_blank');
}

function bindAbout() {
  for (const button of all('[data-about]')) button.addEventListener('click', () => openAbout(button.dataset.about));
  for (const button of all('#about [data-to]')) button.addEventListener('click', () => openAbout(button.dataset.to));
  for (const button of all('#about [data-jump]')) button.addEventListener('click', () => jumpTo(button.dataset.jump));
  for (const button of all('#about [data-pull]')) button.addEventListener('click', () => { fetchFilm(); pullTo(Number(button.dataset.pull)); });
  $('#open .film').addEventListener('pointerdown', dragFilm);
  $('#story').addEventListener('scroll', markPart, { passive: true });
  for (const link of all('#about [data-file]')) link.addEventListener('click', readFile);
  $('#open input').addEventListener('input', event => { cancelAnimationFrame(film.run); fetchFilm(); showFrame(Number(event.target.value)); });
  new IntersectionObserver(seen => { if (seen.some(item => item.isIntersecting)) fetchFilm(); }, { root: $('#story'), rootMargin: '0px 0px 200px' }).observe($('#open'));
  $('#shut').append(icon('close'));
  $('#shut').addEventListener('click', closeAbout);
  $('#about').addEventListener('cancel', event => { event.preventDefault(); closeAbout(); });
  $('#cite button').addEventListener('click', async event => {
    const text = $('#cite q').textContent;
    try { await navigator.clipboard.writeText(text); event.target.textContent = '複製好了'; } catch (error) { getSelection().selectAllChildren($('#cite q')); event.target.textContent = '已選取'; }
    setTimeout(() => { event.target.textContent = '複製'; }, 1800);
  });
  fillSums();
  showFrame(23);
  const wanted = new URLSearchParams(location.search).get('about');
  if (wanted !== null) showAbout(wanted);
}
