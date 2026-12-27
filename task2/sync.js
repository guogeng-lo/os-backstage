/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const SYNC_PROGRAMS = {
  none: ['LOAD', 'ADD', 'STORE'],
  load: ['LOCK', 'LOAD', 'UNLOCK', 'ADD', 'STORE'],
  store: ['LOAD', 'ADD', 'LOCK', 'STORE', 'UNLOCK'],
  mutex: ['LOCK', 'LOAD', 'ADD', 'STORE', 'UNLOCK']
};

const MAX_SYNC_ORDERS = 2000;

function checkSync(options) {
  const problems = [];
  const outside = (value, min, max) => value !== undefined && (!Number.isInteger(value) || value < min || value > max);
  if (!options || !Object.keys(SYNC_PROGRAMS).includes(options.mode)) return [{ field: 'mode' }];
  if (outside(options.threads, 2, 4)) problems.push({ field: 'threads' });
  if (outside(options.loops, 1, 10)) problems.push({ field: 'loops' });
  return problems;
}

function createSync(options) {
  const problems = checkSync(options);
  if (problems.length > 0) {
    throw new RangeError('同步設定不合理：' + problems.map(problem => problem.field).join('、'));
  }
  const loops = options.loops || 1;
  const count = options.threads || 2;
  const program = [];
  const threads = [];
  for (let i = 0; i < loops; i++) program.push(...SYNC_PROGRAMS[options.mode]);
  for (let id = 1; id <= count; id++) {
    threads.push({ id: id, pc: 0, register: null, seen: 0, waiting: false });
  }
  return {
    mode: options.mode,
    program: program,
    counter: 0,
    stores: [],
    lock: null,
    queue: [],
    threads: threads
  };
}

function copySync(state) {
  return {
    mode: state.mode,
    program: state.program,
    counter: state.counter,
    stores: state.stores.slice(),
    lock: state.lock,
    queue: state.queue.slice(),
    threads: state.threads.map(thread => Object.assign({}, thread))
  };
}

function nextOperation(state, id) {
  return state.program[state.threads[id - 1].pc] || null;
}

function canStepSync(state, id) {
  const thread = state.threads[id - 1];
  return Boolean(thread) && !thread.waiting && thread.pc < state.program.length;
}

function isSyncDone(state) {
  return state.threads.every(thread => thread.pc === state.program.length);
}

function stepSync(state, id) {
  if (!canStepSync(state, id)) return null;
  const next = copySync(state);
  const thread = next.threads[id - 1];
  const operation = nextOperation(state, id);
  const event = { thread: id, operation: operation };

  if (operation === 'LOCK') {
    if (next.lock === null) {
      next.lock = id;
      thread.pc++;
      event.result = 'got';
    } else {
      next.queue.push(id);
      thread.waiting = true;
      event.result = 'wait';
      event.owner = next.lock;
    }
  }

  if (operation === 'LOAD') {
    thread.register = next.counter;
    thread.seen = next.stores.length;
    thread.pc++;
    event.value = thread.register;
  }

  if (operation === 'ADD') {
    event.before = thread.register;
    thread.register = thread.register + 1;
    thread.pc++;
    event.value = thread.register;
  }

  if (operation === 'STORE') {
    event.before = next.counter;
    event.value = thread.register;
    event.same = next.counter === thread.register;
    event.lost = next.stores.slice(thread.seen);
    next.counter = thread.register;
    next.stores.push(id);
    thread.pc++;
  }

  if (operation === 'UNLOCK') {
    thread.pc++;
    if (next.queue.length > 0) {
      const first = next.threads[next.queue.shift() - 1];
      first.waiting = false;
      first.pc++;
      next.lock = first.id;
      event.next = first.id;
    } else {
      next.lock = null;
      event.next = null;
    }
  }

  return { state: next, event: event };
}

function replaySync(options, order) {
  const steps = [{ state: createSync(options), event: null }];
  for (let i = 0; i < order.length; i++) {
    const result = stepSync(steps[i].state, order[i]);
    if (result === null) return { steps: steps, error: i };
    steps.push(result);
  }
  return { steps: steps, error: null };
}

function listSyncOrders(options) {
  const results = [];
  function visit(state, order, lost) {
    if (isSyncDone(state)) {
      if (results.length === MAX_SYNC_ORDERS) throw new RangeError('交錯超過' + MAX_SYNC_ORDERS + '種，請減少次數');
      results.push({ order: order, counter: state.counter, lost: lost });
      return;
    }
    for (const thread of state.threads) {
      const result = stepSync(state, thread.id);
      if (result === null) continue;
      const hit = result.event.operation === 'STORE' && result.event.lost.length > 0;
      visit(result.state, order.concat(thread.id), lost || hit);
    }
  }
  visit(createSync(options), [], false);
  return results;
}

function countSyncResults(results) {
  const counts = {};
  for (const result of results) counts[result.counter] = (counts[result.counter] || 0) + 1;
  return counts;
}

if (typeof module !== 'undefined') {
  module.exports = {
    checkSync: checkSync,
    createSync: createSync,
    nextOperation: nextOperation,
    canStepSync: canStepSync,
    isSyncDone: isSyncDone,
    stepSync: stepSync,
    replaySync: replaySync,
    listSyncOrders: listSyncOrders,
    countSyncResults: countSyncResults
  };
}
