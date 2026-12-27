/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const LOCK_RULES = ['own', 'same', 'all', 'back', 'bank', 'watch'];
const MAX_LOCK_STATES = 100000;

function checkLocks(options) {
  if (!options || !LOCK_RULES.includes(options.rule)) return [{ field: 'rule' }];
  const plans = options.plans;
  if (!Array.isArray(plans) || plans.length < 2 || plans.length > 4) return [{ field: 'plans' }];
  const good = plan => Array.isArray(plan) && plan.length === 2 && plan[0] !== plan[1] && plan.every(lock => Number.isInteger(lock) && lock >= 0 && lock < plans.length);
  return plans.map((plan, i) => ({ field: 'plan', thread: i + 1, bad: !good(plan) })).filter(problem => problem.bad).map(problem => ({ field: problem.field, thread: problem.thread }));
}

function createLocks(options) {
  const problems = checkLocks(options);
  if (problems.length > 0) {
    throw new RangeError('鎖的設定不合理：' + problems.map(problem => (problem.thread ? problem.thread + '號的' : '') + problem.field).join('、'));
  }
  return {
    rule: options.rule,
    owners: options.plans.map(() => null),
    queue: [],
    threads: options.plans.map((plan, i) => ({
      id: i + 1,
      plan: options.rule === 'same' ? plan.slice().sort((a, b) => a - b) : plan.slice(),
      pc: 0,
      waiting: false
    }))
  };
}

function copyLocks(state) {
  return {
    rule: state.rule,
    owners: state.owners.slice(),
    queue: state.queue.slice(),
    threads: state.threads.map(thread => Object.assign({}, thread))
  };
}

const lockSteps = state => (state.rule === 'all' ? 2 : 3);
const locksOf = (state, id) => state.owners.map((owner, lock) => (owner === id ? lock : -1)).filter(lock => lock >= 0);

function nextLockStep(state, id) {
  const thread = state.threads[id - 1];
  if (thread.pc >= lockSteps(state)) return null;
  if (thread.pc === lockSteps(state) - 1) return { operation: 'WORK', locks: thread.plan };
  return { operation: 'LOCK', locks: state.rule === 'all' ? thread.plan : [thread.plan[thread.pc]] };
}

function canStepLocks(state, id) {
  const thread = state.threads[id - 1];
  return Boolean(thread) && !thread.waiting && thread.pc < lockSteps(state);
}

const isLocksDone = state => state.threads.every(thread => thread.pc === lockSteps(state));
const isLocksStuck = state => !isLocksDone(state) && state.threads.every(thread => !canStepLocks(state, thread.id));

function isLocksSafe(state) {
  const free = state.owners.map(owner => owner === null);
  let left = state.threads.filter(thread => thread.pc < lockSteps(state));
  while (left.length > 0) {
    const lucky = left.find(thread => thread.plan.every(lock => free[lock] || state.owners[lock] === thread.id));
    if (!lucky) return false;
    for (const lock of locksOf(state, lucky.id)) free[lock] = true;
    left = left.filter(thread => thread !== lucky);
  }
  return true;
}

function findWaitCycle(state) {
  const waitsFor = id => {
    const thread = state.threads[id - 1];
    if (!thread.waiting) return null;
    const lock = nextLockStep(state, id).locks.find(item => state.owners[item] !== null && state.owners[item] !== id);
    return lock === undefined ? null : state.owners[lock];
  };
  for (const thread of state.threads) {
    const path = [];
    let id = thread.id;
    while (id !== null && !path.includes(id)) {
      path.push(id);
      id = waitsFor(id);
    }
    if (id !== null) return path.slice(path.indexOf(id));
  }
  return [];
}

function canGive(state, id) {
  const locks = nextLockStep(state, id).locks;
  if (locks.some(lock => state.owners[lock] !== null)) return false;
  if (state.rule !== 'bank') return true;
  const after = copyLocks(state);
  giveLocks(after, id);
  return isLocksSafe(after);
}

function giveLocks(state, id) {
  const locks = nextLockStep(state, id).locks;
  for (const lock of locks) state.owners[lock] = id;
  state.threads[id - 1].pc++;
  state.threads[id - 1].waiting = false;
  return locks;
}

function freeLocks(state, id) {
  const freed = locksOf(state, id);
  const given = [];
  for (const lock of freed) state.owners[lock] = null;
  for (let i = 0; i < state.queue.length;) {
    if (!canGive(state, state.queue[i])) { i++; continue; }
    const lucky = state.queue.splice(i, 1)[0];
    given.push({ thread: lucky, locks: giveLocks(state, lucky) });
    i = 0;
  }
  return { freed: freed, given: given };
}

function stepLocks(state, id) {
  if (!canStepLocks(state, id)) return null;
  const next = copyLocks(state);
  const thread = next.threads[id - 1];
  const wanted = nextLockStep(state, id);
  const event = { thread: id, operation: wanted.operation, locks: wanted.locks.slice(), freed: [], given: [] };

  if (wanted.operation === 'WORK') {
    thread.pc++;
    Object.assign(event, freeLocks(next, id));
  } else if (canGive(next, id)) {
    giveLocks(next, id);
    event.result = 'got';
  } else {
    const busy = wanted.locks.find(lock => state.owners[lock] !== null);
    event.owner = busy === undefined ? null : state.owners[busy];
    if (state.rule === 'back' && locksOf(state, id).length > 0) {
      event.result = 'back';
      thread.pc = 0;
      Object.assign(event, freeLocks(next, id));
    } else {
      event.result = 'wait';
      thread.waiting = true;
      next.queue.push(id);
      const cycle = state.rule === 'watch' ? findWaitCycle(next) : [];
      if (cycle.length > 0) {
        event.result = 'recover';
        event.cycle = cycle;
        next.queue.pop();
        thread.waiting = false;
        thread.pc = 0;
        Object.assign(event, freeLocks(next, id));
      }
    }
  }
  return { state: next, event: event };
}

function replayLocks(options, order) {
  const steps = [{ state: createLocks(options), event: null }];
  for (let i = 0; i < order.length; i++) {
    const result = stepLocks(steps[i].state, order[i]);
    if (result === null) return { steps: steps, error: i };
    steps.push(result);
  }
  return { steps: steps, error: null };
}

function exploreLocks(options) {
  const seen = new Map();
  const result = { states: 0, stuck: 0, loops: false, orders: 0, stuckOrders: 0 };
  const keyOf = state => state.owners.join() + '|' + state.queue.join() + '|' + state.threads.map(thread => thread.pc + (thread.waiting ? 'w' : '')).join();
  function visit(state) {
    const key = keyOf(state);
    if (seen.has(key)) {
      if (seen.get(key) === null) result.loops = true;
      return seen.get(key) || { orders: 0, stuck: 0 };
    }
    if (seen.size === MAX_LOCK_STATES) throw new RangeError('狀態太多了，請減少人數');
    seen.set(key, null);
    const stuck = isLocksStuck(state);
    let total = { orders: isLocksDone(state) || stuck ? 1 : 0, stuck: stuck ? 1 : 0 };
    if (stuck) result.stuck++;
    for (const thread of state.threads) {
      const step = stepLocks(state, thread.id);
      if (step === null) continue;
      const rest = visit(step.state);
      total = { orders: total.orders + rest.orders, stuck: total.stuck + rest.stuck };
    }
    seen.set(key, total);
    return total;
  }
  const all = visit(createLocks(options));
  result.states = seen.size;
  if (!result.loops) Object.assign(result, { orders: all.orders, stuckOrders: all.stuck });
  return result;
}

if (typeof module !== 'undefined') {
  module.exports = {
    checkLocks: checkLocks,
    createLocks: createLocks,
    nextLockStep: nextLockStep,
    canStepLocks: canStepLocks,
    isLocksDone: isLocksDone,
    isLocksStuck: isLocksStuck,
    isLocksSafe: isLocksSafe,
    findWaitCycle: findWaitCycle,
    locksOf: locksOf,
    stepLocks: stepLocks,
    replayLocks: replayLocks,
    exploreLocks: exploreLocks
  };
}
