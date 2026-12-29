/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const BUFFER_LIMITS = { total: 12, slots: 12, start: 20, net: 20, each: 5, seconds: 40 };

function checkBuffer(setup) {
  const problems = [];
  const outside = (value, min, max) => !Number.isInteger(value) || value < min || value > max;
  if (!Array.isArray(setup.net) || outside(setup.net.length, 1, BUFFER_LIMITS.net) || setup.net.some(value => value !== 0 && value !== 1)) problems.push({ field: 'net' });
  for (const field of ['total', 'slots', 'start']) if (outside(setup[field], 1, BUFFER_LIMITS[field])) problems.push({ field: field });
  if (setup.each !== undefined && outside(setup.each, 1, BUFFER_LIMITS.each)) problems.push({ field: 'each' });
  return problems;
}

function simulateBuffer(setup) {
  const problems = checkBuffer(setup);
  if (problems.length > 0) throw new RangeError('暫存區輸入不合理：' + problems.map(problem => problem.field).join('、'));
  const { net, total, slots, start, each = 1 } = setup;
  const tray = new Array(slots).fill(null);
  const steps = [];
  let write = 0, read = 0, count = 0, got = 0, shown = 0, stalls = 0, waited = 0, ready = 0;
  const dead = net.every(value => value === 0);
  const limit = dead ? Math.min(BUFFER_LIMITS.seconds, Math.max(net.length, start + 1)) : BUFFER_LIMITS.seconds;
  while (shown < total && steps.length < limit) {
    const second = steps.length + 1;
    const step = { second: second, had: tray.slice(), read: read, write: write, play: 'save', from: null, link: 'cut', got: null, to: null, over: null, part: [ready / each, ready / each] };
    if (second > start) {
      if (count > 0) {
        step.play = tray[read];
        step.from = read;
        tray[read] = null;
        read = (read + 1) % slots;
        count--;
        shown++;
      } else {
        step.play = 'wait';
        waited++;
        if (steps[steps.length - 1].play !== 'wait') stalls++;
      }
    }
    if (got === total) step.link = 'rest';
    else if (net[(second - 1) % net.length] === 1) {
      if (ready === each - 1 && count === slots) step.link = 'full';
      else {
        step.link = 'load';
        step.part[1] = ++ready / each;
        if (ready === each) {
          ready = 0;
          step.link = 'down';
          step.got = ++got;
          step.to = write;
          tray[write] = got;
          write = (write + 1) % slots;
          count++;
        }
      }
    }
    step.tray = tray.slice();
    step.count = count;
    step.shown = shown;
    step.next = got < total ? got + 1 : null;
    steps.push(step);
  }
  const finished = shown === total;
  return { steps: steps, stalls: stalls, waited: waited, end: steps.length, lost: steps.filter(step => step.link === 'full').length, finished: finished, reason: finished ? null : dead ? 'offline' : 'long' };
}

function explainWait(result) {
  const first = result.steps.findIndex(step => step.play !== 'save'), before = first < 0 ? result.steps : result.steps.slice(0, first);
  const had = before.length ? before[before.length - 1].count : 0, since = had ? before.findIndex(step => step.count === had) + 1 : 0, after = before.slice(since);
  const when = link => after.filter(step => step.link === link).map(step => step.second);
  return { had: had, since: since, extra: after.length, full: when('full'), cut: when('cut'), load: when('load'), rest: when('rest') };
}

function replayBuffer(ops, slots, total) {
  const tray = new Array(slots).fill(null);
  const steps = [];
  let write = 0, read = 0, count = 0, got = 0, last = null, thirsty = false, blocked = false;
  function act(op, auto) {
    const step = { op: op, auto: Boolean(auto), second: steps.length + 1, had: tray.slice(), read: read, write: write, play: null, from: null, link: 'idle', got: null, to: null, over: null };
    if (op === 'get') {
      thirsty = count === 0 && got < total;
      if (thirsty) step.play = 'wait';
      else if (count === 0) step.play = 'end';
      else {
        step.play = last = tray[read];
        step.from = read;
        tray[read] = null;
        read = (read + 1) % slots;
        count--;
      }
    } else if (got === total) step.link = 'rest';
    else if (count < slots || op === 'force') {
      blocked = false;
      step.link = 'down';
      step.got = ++got;
      step.to = write;
      step.over = tray[write];
      tray[write] = got;
      write = (write + 1) % slots;
      if (step.over === null) count++;
    } else {
      blocked = true;
      step.link = 'full';
    }
    step.playing = thirsty ? 'wait' : null;
    step.blocked = blocked;
    step.loaded = got === total;
    step.ended = got === total && count === 0;
    step.tray = tray.slice();
    step.count = count;
    step.shown = last;
    step.next = got < total ? got + 1 : null;
    steps.push(step);
  }
  for (const op of ops) {
    act(op);
    if (thirsty && count > 0) act('get', true);
    else if (blocked && count < slots) act('put', true);
  }
  return { steps: steps };
}

function explainBuffer(result) {
  const stall = result.steps.find(step => step.play === 'wait');
  const missing = stall ? stall.shown + 1 : null;
  const came = stall ? result.steps.find(step => step.got === missing) : null;
  return { stall: stall ? stall.second : null, missing: missing, came: came ? came.second : null, lost: result.steps.filter(step => step.link === 'full').map(step => step.second), cut: result.steps.filter(step => step.link === 'cut').map(step => step.second) };
}

function replayCards(moves, slots, total) {
  const tray = new Array(slots).fill(null);
  const cards = Array.from({ length: slots }, (_, i) => 'E' + i);
  const who = { d: { at: 0, waiting: false, card: null }, p: { at: 0, waiting: false, card: null } };
  const steps = [];
  let write = 0, read = 0, got = 0, shown = null;
  const spotsOf = side => cards.map((place, i) => (place[0] === side ? { card: i, spot: Number(place.slice(1)) } : null)).filter(Boolean).sort((a, b) => a.spot - b.spot);
  const free = side => { const used = spotsOf(side).map(item => item.spot); let spot = 0; while (used.includes(spot)) spot++; return side + spot; };
  const over = name => who[name].at === 0 && !who[name].waiting && got === total && (name === 'd' || (tray.every(item => item === null) && who.d.at === 0 && spotsOf('F').length === 0));
  function act(name, auto) {
    const me = who[name], other = who[name === 'd' ? 'p' : 'd'], down = name === 'd';
    const step = { who: name, auto: Boolean(auto), had: tray.slice(), cardsHad: cards.slice(), read: read, write: write, play: null, from: null, link: 'idle', got: null, to: null, over: null, wake: null, kind: null, second: steps.length + 1 };
    if (over(name)) step.kind = 'rest';
    else if (me.at === 0) {
      const pile = spotsOf(down ? 'E' : 'F').pop();
      if (pile) { me.card = pile.card; cards[me.card] = down ? 'D' : 'P'; me.at = 1; step.kind = 'take'; } else { me.waiting = true; step.kind = 'wait'; }
    } else if (me.at === 1) {
      if (down) { step.link = 'down'; step.got = ++got; step.to = write; tray[write] = got; write = (write + 1) % slots; } else { step.play = shown = tray[read]; step.from = read; tray[read] = null; read = (read + 1) % slots; }
      me.at = 2;
      step.kind = 'work';
    } else {
      step.kind = 'give';
      if (other.waiting) {
        Object.assign(other, { waiting: false, at: 1, card: me.card });
        cards[me.card] = down ? 'P' : 'D';
        step.wake = down ? 'p' : 'd';
      } else cards[me.card] = free(down ? 'F' : 'E');
      me.card = null;
      me.at = 0;
    }
    step.cards = cards.slice();
    step.tray = tray.slice();
    step.count = tray.filter(item => item !== null).length;
    step.empties = spotsOf('E').length;
    step.fulls = spotsOf('F').length;
    step.hands = { d: who.d.card, p: who.p.card };
    step.at = { d: who.d.at, p: who.p.at };
    step.waits = { d: who.d.waiting, p: who.p.waiting };
    step.playing = who.p.waiting ? 'wait' : null;
    step.blocked = who.d.waiting;
    step.shown = shown;
    step.next = got < total ? got + 1 : null;
    step.loaded = got === total;
    step.ended = over('p') && got === total;
    steps.push(step);
  }
  function finish(name, auto) {
    do act(name, auto); while (who[name].at !== 0);
  }
  for (const move of moves) {
    const name = move.toLowerCase();
    if (who[name].waiting) continue;
    if (move === name) { act(name); continue; }
    finish(name);
    const other = name === 'd' ? 'p' : 'd';
    if (who[other].at === 1 && !who[other].waiting) { finish(other, true); if (who[name].at === 1) finish(name, true); }
  }
  return { steps: steps };
}

if (typeof module !== 'undefined') module.exports = { BUFFER_LIMITS, checkBuffer, simulateBuffer, replayBuffer, explainBuffer, explainWait, replayCards };
