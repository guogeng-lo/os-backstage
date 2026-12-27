/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const BUFFER_LIMITS = { total: 12, slots: 12, start: 20, net: 20, seconds: 40 };

function checkBuffer(setup) {
  const problems = [];
  const outside = (value, min, max) => !Number.isInteger(value) || value < min || value > max;
  if (!Array.isArray(setup.net) || outside(setup.net.length, 1, BUFFER_LIMITS.net) || setup.net.some(value => value !== 0 && value !== 1)) problems.push({ field: 'net' });
  for (const field of ['total', 'slots', 'start']) if (outside(setup[field], 1, BUFFER_LIMITS[field])) problems.push({ field: field });
  return problems;
}

function simulateBuffer(setup) {
  const problems = checkBuffer(setup);
  if (problems.length > 0) throw new RangeError('暫存區輸入不合理：' + problems.map(problem => problem.field).join('、'));
  const { net, total, slots, start } = setup;
  const tray = new Array(slots).fill(null);
  const steps = [];
  let write = 0, read = 0, count = 0, got = 0, shown = 0, stalls = 0, waited = 0;
  const dead = net.every(value => value === 0);
  const limit = dead ? Math.min(BUFFER_LIMITS.seconds, Math.max(net.length, start + 1)) : BUFFER_LIMITS.seconds;
  while (shown < total && steps.length < limit) {
    const second = steps.length + 1;
    const step = { second: second, had: tray.slice(), read: read, write: write, play: 'save', from: null, link: 'cut', got: null, to: null, over: null };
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
      if (count < slots) {
        step.link = 'down';
        step.got = ++got;
        step.to = write;
        tray[write] = got;
        write = (write + 1) % slots;
        count++;
      } else step.link = 'full';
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

function replayBuffer(ops, slots, total) {
  const tray = new Array(slots).fill(null);
  const steps = [];
  let write = 0, read = 0, count = 0, got = 0, last = null, thirsty = false, blocked = false;
  function act(op, auto) {
    const step = { op: op, auto: Boolean(auto), second: steps.length + 1, had: tray.slice(), read: read, write: write, play: null, from: null, link: 'idle', got: null, to: null, over: null };
    if (op === 'get') {
      thirsty = count === 0;
      if (thirsty) step.play = 'wait';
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

if (typeof module !== 'undefined') module.exports = { BUFFER_LIMITS, checkBuffer, simulateBuffer, replayBuffer, explainBuffer };
