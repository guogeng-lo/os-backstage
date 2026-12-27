/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const SCHEDULE_ALGOS = ['FCFS', 'SJF', 'SRTF', 'RR'];

function pickNext(queue, algo, left) {
  let best = 0;
  if (algo === 'SJF' || algo === 'SRTF') {
    for (let i = 1; i < queue.length; i++) {
      if (left[queue[i]] < left[queue[best]]) best = i;
    }
  }
  return best;
}

function simulateSchedule(jobs, options) {
  const problems = checkJobs(jobs, options);
  if (problems.length > 0) {
    throw new RangeError('排程輸入不合理：' + problems.map(problem => (problem.id || '') + problem.field).join('、'));
  }

  const algo = options.algo;
  const quantum = options.quantum;
  const newFirst = options.newFirst !== false;
  const switchCost = options.switchCost || 0;

  const left = Object.create(null);
  const firstRun = Object.create(null);
  const finish = Object.create(null);
  const order = jobs.slice().sort((a, b) => a.arrival - b.arrival);
  for (const job of jobs) left[job.id] = job.burst;

  const steps = [];
  const segments = [];
  let queue = [];
  let running = null;
  let next = null;
  let last = null;
  let slice = 0;
  let switching = 0;
  let switches = 0;
  let doneCount = 0;
  let time = 0;

  function addSegment(type, id, fresh) {
    const tail = segments[segments.length - 1];
    if (tail && !fresh && tail.type === type && tail.id === id) tail.end = time + 1;
    else segments.push({ type: type, id: id, start: time, end: time + 1 });
  }

  while (true) {
    const events = [];
    const arrived = order.filter(job => job.arrival === time).map(job => job.id);
    let expired = null;
    let fresh = false;

    if (running !== null && left[running] === 0) {
      finish[running] = time;
      doneCount++;
      events.push({ type: 'finish', id: running });
      running = null;
    } else if (running !== null && algo === 'RR' && slice === quantum) {
      expired = running;
      running = null;
    }

    if (expired !== null && !newFirst) queue.push(expired);
    for (const id of arrived) queue.push(id);
    if (expired !== null && newFirst) queue.push(expired);
    if (arrived.length) events.push({ type: 'arrive', ids: arrived });
    if (expired !== null) {
      events.push({ type: 'expire', id: expired, tie: arrived.length > 0, alone: queue.length === 1 });
    }

    if (algo === 'SRTF' && running !== null && queue.length) {
      const candidate = queue[pickNext(queue, algo, left)];
      if (left[candidate] < left[running]) {
        events.push({ type: 'preempt', id: running, by: candidate, left: left[running], byLeft: left[candidate] });
        queue.push(running);
        running = null;
      }
    }

    if (doneCount === jobs.length) {
      steps.push({ time: time, running: null, next: null, queue: [], left: Object.assign(Object.create(null), left), events: events, slice: 0 });
      break;
    }

    if (algo === 'SRTF' && next !== null && switching === 0 && queue.length) {
      const candidate = queue[pickNext(queue, algo, left)];
      if (left[candidate] < left[next]) {
        events.push({ type: 'late', id: next, by: candidate, left: left[next], byLeft: left[candidate] });
        queue.push(next);
        last = next;
        next = null;
      }
    }

    if (running === null && next === null && queue.length) {
      const waiting = queue.slice();
      const index = pickNext(queue, algo, left);
      next = queue.splice(index, 1)[0];
      if (last !== null && last !== next) {
        switches++;
        switching = switchCost;
      }
      events.push({ type: 'pick', id: next, from: waiting, left: left[next] });
      fresh = true;
    }

    if (next !== null && switching === 0) {
      running = next;
      last = next;
      next = null;
      slice = 0;
      fresh = true;
      if (firstRun[running] === undefined) firstRun[running] = time;
    }

    steps.push({ time: time, running: running, next: next, queue: queue.slice(), left: Object.assign(Object.create(null), left), events: events, slice: slice });

    if (running !== null) {
      addSegment('run', running, fresh);
      left[running]--;
      slice++;
    } else if (next !== null) {
      addSegment('switch', next, false);
      switching--;
    } else {
      addSegment('idle', null, false);
    }
    time++;
  }

  return Object.assign(summarize(jobs, finish, firstRun), {
    steps: steps,
    segments: segments,
    total: time,
    switches: switches
  });
}

function summarize(jobs, finish, firstRun) {
  const rows = jobs.map(job => {
    const turnaround = finish[job.id] - job.arrival;
    return {
      id: job.id,
      finish: finish[job.id],
      turnaround: turnaround,
      waiting: turnaround - job.burst,
      response: firstRun[job.id] - job.arrival
    };
  });
  const average = key => rows.reduce((sum, row) => sum + row[key], 0) / rows.length;
  return { rows: rows, avgWaiting: average('waiting'), avgTurnaround: average('turnaround'), avgResponse: average('response') };
}

function simulateManual(jobs, picks, options) {
  const switchCost = (options && options.switchCost) || 0;
  const problems = checkJobs(jobs, { algo: 'FCFS', switchCost: switchCost });
  if (problems.length > 0) {
    throw new RangeError('排程輸入不合理：' + problems.map(problem => (problem.id || '') + problem.field).join('、'));
  }
  const left = Object.create(null);
  const firstRun = Object.create(null);
  const finish = Object.create(null);
  const order = jobs.slice().sort((a, b) => a.arrival - b.arrival);
  for (const job of jobs) left[job.id] = job.burst;

  const steps = [];
  const segments = [];
  let queue = [];
  let running = null;
  let next = null;
  let last = null;
  let switching = 0;
  let newcomers = false;
  let switches = 0;
  let used = 0;
  let doneCount = 0;
  let time = 0;
  let pending = null;

  while (true) {
    const events = [];
    const arrived = order.filter(job => job.arrival === time).map(job => job.id);
    let ended = false;

    if (running !== null && left[running] === 0) {
      finish[running] = time;
      doneCount++;
      events.push({ type: 'finish', id: running });
      running = null;
      ended = true;
    }
    for (const id of arrived) queue.push(id);
    if (arrived.length) {
      events.push({ type: 'arrive', ids: arrived });
      newcomers = true;
    }

    const now = running !== null ? running : next;
    const choices = now === null ? queue.slice() : [now].concat(queue);
    const ask = next !== null ? switching === 0 && newcomers : choices.length > 0 && (ended || arrived.length > 0);
    if (ask) {
      if (choices.length > 1 && used === picks.length) {
        pending = { time: time, options: choices, running: now };
      } else {
        const chosen = choices.length > 1 ? picks[used++] : choices[0];
        if (!choices.includes(chosen)) throw new RangeError('現在不能選' + chosen);
        newcomers = false;
        if (chosen !== now) {
          if (now !== null) {
            events.push({ type: running !== null ? 'preempt' : 'late', id: now, by: chosen, left: left[now], byLeft: left[chosen] });
            queue.push(now);
            last = now;
          }
          events.push({ type: 'pick', id: chosen, from: queue.slice(), left: left[chosen] });
          queue = queue.filter(id => id !== chosen);
          running = null;
          next = chosen;
          if (last !== null && last !== chosen) {
            switches++;
            switching = switchCost;
          }
        }
      }
    }

    if (pending === null && next !== null && switching === 0) {
      running = next;
      last = next;
      next = null;
      if (firstRun[running] === undefined) firstRun[running] = time;
    }

    steps.push({ time: time, running: running, next: next, queue: queue.slice(), left: Object.assign(Object.create(null), left), events: events, slice: 0 });
    if (pending !== null || doneCount === jobs.length) break;

    const type = running !== null ? 'run' : next !== null ? 'switch' : 'idle';
    const id = running !== null ? running : next;
    const tail = segments[segments.length - 1];
    if (tail && tail.type === type && tail.id === id) tail.end = time + 1;
    else segments.push({ type: type, id: id, start: time, end: time + 1 });
    if (running !== null) left[running]--;
    else if (next !== null) switching--;
    time++;
  }

  return Object.assign(summarize(jobs, finish, firstRun), {
    steps: steps,
    segments: segments,
    total: time,
    switches: switches,
    pending: pending
  });
}

function checkJobs(jobs, options) {
  const problems = [];
  const outside = (value, min, max) => !Number.isInteger(value) || value < min || value > max;
  if (!Array.isArray(jobs) || outside(jobs.length, 1, 8)) return [{ field: 'count' }];
  const seen = new Set();
  for (const job of jobs) {
    if (typeof job.id !== 'string' || job.id === '' || seen.has(job.id)) problems.push({ id: job.id, field: 'id' });
    seen.add(job.id);
    if (outside(job.arrival, 0, 99)) problems.push({ id: job.id, field: 'arrival' });
    if (outside(job.burst, 1, 99)) problems.push({ id: job.id, field: 'burst' });
  }
  if (!options || !SCHEDULE_ALGOS.includes(options.algo)) return problems.concat({ field: 'algo' });
  if (options.algo === 'RR' && outside(options.quantum, 1, 100)) problems.push({ field: 'quantum' });
  if (options.switchCost !== undefined && outside(options.switchCost, 0, 10)) problems.push({ field: 'switchCost' });
  return problems;
}

if (typeof module !== 'undefined') module.exports = { simulateSchedule: simulateSchedule, simulateManual: simulateManual, checkJobs: checkJobs };
