/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const fs = require('fs');
const path = require('path');
const { simulateSchedule, simulateManual, checkJobs } = require('../task1/scheduler.js');
const { explainStep, explainPick } = require('../task1/explain.js');
const sync = require('../task2/sync.js');
const deadlock = require('../task2/deadlock.js');
const paging = require('../task3/paging.js');
const buffer = require('../task4/buffer.js');
const fixtures = require('./fixtures.json');

const rows = [];
const refused = calls => calls.filter(call => {
  try {
    call();
    return false;
  } catch (error) {
    return error instanceof RangeError;
  }
}).length;
const show = value => (typeof value === 'string' ? value : JSON.stringify(value));

function check(task, name, input, expected, actual) {
  const pass = JSON.stringify(expected) === JSON.stringify(actual);
  rows.push({ task: task, name: name, input: input, expected: show(expected), actual: show(actual), pass: pass });
}

const round = number => Math.round(number * 100) / 100;
const makeJobs = list => list.map((item, i) => ({ id: 'P' + (i + 1), arrival: item[0], burst: item[1] }));
const waiting = (list, options) => round(simulateSchedule(makeJobs(list), options).avgWaiting);
const gantt = result => result.segments.map(s => (s.type === 'run' ? s.id : s.type) + '[' + s.start + '-' + s.end + ']').join(' ');
const faults = (pages, frames, algo) => paging.simulatePaging(pages, frames, algo).faults;
const list = text => paging.parseReference(text).pages;

const three = [[0, 24], [0, 3], [0, 3]];
const four = [[0, 8], [1, 4], [2, 9], [3, 5]];
check(1, 'FCFS平均等待', 'P1(0,24) P2(0,3) P3(0,3)', 17, waiting(three, { algo: 'FCFS' }));
check(1, 'SJF平均等待', 'P1(0,24) P2(0,3) P3(0,3)', 3, waiting(three, { algo: 'SJF' }));
check(1, 'RR平均等待，Quantum=4', 'P1(0,24) P2(0,3) P3(0,3)', 5.67, waiting(three, { algo: 'RR', quantum: 4 }));
check(1, 'SJF（不可搶先）平均等待', 'P1(0,8) P2(1,4) P3(2,9) P4(3,5)', 7.75, waiting(four, { algo: 'SJF' }));
check(1, 'SRTF（可搶先）平均等待', 'P1(0,8) P2(1,4) P3(2,9) P4(3,5)', 6.5, waiting(four, { algo: 'SRTF' }));
const course = [[0, 7], [2, 4], [4, 1], [5, 4]];
const four20 = [[0, 53], [0, 17], [0, 68], [0, 24]];
check(1, '經典例題，SJF（不可搶先）', 'P1(0,7) P2(2,4) P3(4,1) P4(5,4)', 4, waiting(course, { algo: 'SJF' }));
check(1, '經典例題，SRTF（可搶先）', 'P1(0,7) P2(2,4) P3(4,1) P4(5,4)', 3, waiting(course, { algo: 'SRTF' }));
check(1, '經典例題，RR，Quantum=20', 'P1(0,53) P2(0,17) P3(0,68) P4(0,24)', 73, waiting(four20, { algo: 'RR', quantum: 20 }));
check(1, 'Quantum很大的時候，RR就跟FCFS一樣', 'P1(0,53) P2(0,17) P3(0,68) P4(0,24)，Quantum=100', waiting(four20, { algo: 'FCFS' }), waiting(four20, { algo: 'RR', quantum: 100 }));
check(1, '同時到達：新來的先排', 'P1(0,4) P2(2,3)，RR，Quantum=2', 2, waiting([[0, 4], [2, 3]], { algo: 'RR', quantum: 2, newFirst: true }));
check(1, '同時到達：換下來的先排', 'P1(0,4) P2(2,3)，RR，Quantum=2', 1, waiting([[0, 4], [2, 3]], { algo: 'RR', quantum: 2, newFirst: false }));
check(1, 'CPU閒置要畫出來', 'P1(2,3)，FCFS', 'idle[0-2] P1[2-5]', gantt(simulateSchedule(makeJobs([[2, 3]]), { algo: 'FCFS' })));
check(1, '切換成本只算在不同Process之間', 'P1(0,3) P2(0,2)，RR，Quantum=2，成本1', 'P1[0-2] switch[2-3] P2[3-5] switch[5-6] P1[6-7]',
  gantt(simulateSchedule(makeJobs([[0, 3], [0, 2]]), { algo: 'RR', quantum: 2, switchCost: 1 })));

check(1, '不合理的輸入會擋下來', 'P1(0,0) P2(-1,3)，RR，Quantum=0', ['P1 burst', 'P2 arrival', 'quantum'],
  checkJobs(makeJobs([[0, 0], [-1, 3]]), { algo: 'RR', quantum: 0 }).map(problem => (problem.id ? problem.id + ' ' : '') + problem.field));

check(1, 'SRTF：切換途中有更短的工作抵達', 'P1(0,1) P2(0,8) P3(2,1)，SRTF，成本2',
  'P1[0-1] switch[1-3] switch[3-5] P3[5-6] switch[6-8] P2[8-16]',
  gantt(simulateSchedule(makeJobs([[0, 1], [0, 8], [2, 1]]), { algo: 'SRTF', switchCost: 2 })));
check(1, 'SRTF：執行中的一定是剩餘時間最短的', '300題SRTF，成本0到3，檢查每一格', 0, (() => {
  let broken = 0;
  for (const item of fixtures.schedules.filter(one => one.algo === 'SRTF')) {
    for (const step of simulateSchedule(item.jobs, item).steps) {
      if (step.running !== null && step.queue.some(id => step.left[id] < step.left[step.running])) broken++;
    }
  }
  return broken;
})());
check(1, '每個工作執行的時間加起來等於Burst', '1200題隨機排程', 0, (() => {
  let broken = 0;
  for (const item of fixtures.schedules) {
    const result = simulateSchedule(item.jobs, item);
    for (const job of item.jobs) {
      const ran = result.segments.filter(one => one.type === 'run' && one.id === job.id).reduce((sum, one) => sum + one.end - one.start, 0);
      if (ran !== job.burst) broken++;
    }
  }
  return broken;
})());
const good = makeJobs([[0, 2], [0, 2]]);
check(1, '會讓模擬停不下來的輸入要直接拒絕', '切換成本-1、0.5、11；ID重複；Arrival=1.5；Burst=0；沒有工作；9個工作；不存在的演算法；Quantum=0', 10, refused([
  () => simulateSchedule(good, { algo: 'FCFS', switchCost: -1 }),
  () => simulateSchedule(good, { algo: 'FCFS', switchCost: 0.5 }),
  () => simulateSchedule(good, { algo: 'FCFS', switchCost: 11 }),
  () => simulateSchedule([good[0], good[0]], { algo: 'FCFS' }),
  () => simulateSchedule(makeJobs([[1.5, 2]]), { algo: 'FCFS' }),
  () => simulateSchedule(makeJobs([[0, 0]]), { algo: 'FCFS' }),
  () => simulateSchedule([], { algo: 'FCFS' }),
  () => simulateSchedule(makeJobs(new Array(9).fill([0, 1])), { algo: 'FCFS' }),
  () => simulateSchedule(good, { algo: 'ABC' }),
  () => simulateSchedule(good, { algo: 'RR', quantum: 0 })
]));
check(1, '最大的輸入也跑得完', '8個工作各99，RR，Quantum=1，成本10', { total: 8702, switches: 791 }, (() => {
  const result = simulateSchedule(makeJobs(new Array(8).fill([0, 99])), { algo: 'RR', quantum: 1, switchCost: 10 });
  return { total: result.total, switches: result.switches };
})());
check(1, '重複執行結果一樣，也不會改到輸入', 'P1(0,8) P2(1,4) P3(2,9) P4(3,5)，SRTF', true, (() => {
  const jobs = makeJobs(four);
  const before = JSON.stringify(jobs);
  const one = JSON.stringify(simulateSchedule(jobs, { algo: 'SRTF', switchCost: 1 }));
  const two = JSON.stringify(simulateSchedule(jobs, { algo: 'SRTF', switchCost: 1 }));
  return one === two && JSON.stringify(jobs) === before;
})());

check(1, '工作名稱和JavaScript內建的名稱一樣也不會算錯', 'constructor(0,3) __proto__(1,2) toString(2,1)，SRTF，成本1', true, (() => {
  const names = ['constructor', '__proto__', 'toString'];
  const jobs = makeJobs([[0, 3], [1, 2], [2, 1]]);
  const numbers = result => result.rows.map(row => [row.finish, row.turnaround, row.waiting, row.response]);
  const normal = simulateSchedule(jobs, { algo: 'SRTF', switchCost: 1 });
  const odd = simulateSchedule(jobs.map((job, i) => Object.assign({}, job, { id: names[i] })), { algo: 'SRTF', switchCost: 1 });
  return JSON.stringify(numbers(normal)) === JSON.stringify(numbers(odd));
})());

const followManual = item => {
  const target = simulateSchedule(item.jobs, item);
  const rules = { switchCost: item.switchCost };
  const picks = [];
  let result = simulateManual(item.jobs, picks, rules);
  while (result.pending !== null) {
    const step = target.steps[result.pending.time];
    picks.push(step.running !== null ? step.running : step.next);
    result = simulateManual(item.jobs, picks, rules);
  }
  return JSON.stringify([result.rows, result.total, result.segments]) === JSON.stringify([target.rows, target.total, target.segments]);
};
check(1, '自己排：照FCFS、SJF、SRTF的選法排，結果要一樣', '1200題裡的FCFS、SJF、SRTF，切換成本0到3', 0,
  fixtures.schedules.filter(item => item.algo !== 'RR').filter(item => !followManual(item)).length);
check(1, '自己排：切換成本2，排成P2→P3→P1要和SJF一樣', '(0,24) (0,3) (0,3)', [5, 5], [
  simulateManual(makeJobs([[0, 24], [0, 3], [0, 3]]), ['P2', 'P3'], { switchCost: 2 }).avgWaiting,
  simulateSchedule(makeJobs([[0, 24], [0, 3], [0, 3]]), { algo: 'SJF', switchCost: 2 }).avgWaiting
]);
check(1, '說明文字：RR時間用完又剛好有人來，不能說沒有人在排隊', '(0,4) (2,3) Q=2，舊的先排', { queue: ['P2'], wrong: false }, (() => {
  const setup = { jobs: makeJobs([[0, 4], [2, 3]]), algo: 'RR', quantum: 2, newFirst: false };
  const result = simulateSchedule(setup.jobs, setup);
  const words = explainStep(result, 2, setup);
  return { queue: result.steps[2].queue, wrong: (words.title + words.why).includes('沒有人在排隊') };
})());
check(1, '說明文字：已經在做的，不能寫得像還在排隊', '1200題的每一次挑人', { wrong: 0, last: '剛才只剩P1在等，現在輪到它。' }, (() => {
  let wrong = 0;
  for (const item of fixtures.schedules) {
    simulateSchedule(item.jobs, item).steps.forEach(step => {
      const pick = step.events.find(event => event.type === 'pick');
      if (!pick) return;
      const words = explainPick(pick, step, item);
      const others = pick.from.filter(id => id !== pick.id);
      if (/排隊的只有|不用等/.test(words) && item.jobs.find(job => job.id === pick.id).arrival !== step.time) wrong++;
      if (/剛才只剩/.test(words) && others.length > 0) wrong++;
      if (step.queue.includes(pick.id) || !words.includes(pick.id)) wrong++;
    });
  }
  const jobs = makeJobs([[0, 24], [0, 3], [0, 3]]);
  const end = simulateSchedule(jobs, { algo: 'SJF' }).steps[6];
  return { wrong: wrong, last: explainPick(end.events.find(event => event.type === 'pick'), end, { jobs: jobs, algo: 'SJF' }) };
})());
check(1, '說明文字：說沒有人在排隊的時候，隊伍一定是空的', '1200題的每一步', 0, (() => {
  let wrong = 0;
  for (const item of fixtures.schedules) {
    const result = simulateSchedule(item.jobs, item);
    result.steps.forEach((step, time) => {
      if (step.events.length === 0) return;
      const words = explainStep(result, time, item);
      if ((words.title + words.why).includes('沒有人在排隊') && step.queue.length > 0) wrong++;
      if (/undefined|null|NaN/.test(words.title + words.why)) wrong++;
    });
  }
  return wrong;
})());
check(1, '自己排：輪到使用者決定時會停下來', 'P1(0,8) P2(1,4)，還沒選', { time: 1, options: ['P1', 'P2'], running: 'P1' }, simulateManual(makeJobs([[0, 8], [1, 4]]), []).pending);

const play = (mode, order) => sync.replaySync({ mode: mode }, order.split('').map(Number));
const last = result => result.steps[result.steps.length - 1].state.counter;
const free = sync.listSyncOrders({ mode: 'none' });
const locked = sync.listSyncOrders({ mode: 'mutex' });
check(2, '一個做完再換另一個', '無鎖，順序111222', 2, last(play('none', '111222')));
check(2, 'Lost Update', '無鎖，順序121212', 1, last(play('none', '121212')));
check(2, '指出被蓋掉的是誰', '無鎖，順序121212的最後一步', { thread: 2, before: 1, value: 1, same: true, lost: [1] }, (() => {
  const event = play('none', '121212').steps[6].event;
  return { thread: event.thread, before: event.before, value: event.value, same: event.same, lost: event.lost };
})());
check(2, '所有交錯的結果', '無鎖，兩個Thread各加一次', { 1: 18, 2: 2 }, sync.countSyncResults(free));
check(2, '結果是1，就一定有STORE蓋掉別人', '無鎖，20種交錯', 20, free.filter(result => result.lost === (result.counter === 1)).length);
check(2, 'Mutex：對方要排隊', 'Mutex，順序112', { result: 'wait', owner: 1, queue: [2] }, (() => {
  const step = play('mutex', '112').steps[3];
  return { result: step.event.result, owner: step.event.owner, queue: step.state.queue };
})());
check(2, 'Mutex：交還後交給排隊的人', 'Mutex，順序112111222', 2, last(play('mutex', '112111222')));
check(2, 'Mutex：所有走法都得到2', 'Mutex，兩個Thread各加一次', { 2: 10 }, sync.countSyncResults(locked));
check(2, '同時只有一個Thread在臨界區', 'Mutex，10種走法的每一步', 0, (() => {
  let broken = 0;
  for (const result of locked) {
    for (const step of sync.replaySync({ mode: 'mutex' }, result.order).steps) {
      const inside = step.state.threads.filter(thread => !thread.waiting && thread.pc >= 1 && thread.pc <= 4);
      if (inside.length > 1 || (inside.length === 1 && step.state.lock !== inside[0].id)) broken++;
    }
  }
  return broken;
})());
check(2, '只鎖讀取或只鎖寫回，都還是會少算', '兩種鎖法，列出所有走法，看有沒有得到1的', [true, true], ['load', 'store'].map(mode => sync.countSyncResults(sync.listSyncOrders({ mode: mode }))[1] > 0));
check(2, '只鎖一半的時候，得到1的走法都是第二個人讀得太早', '兩種鎖法的所有走法', 0, ['load', 'store'].flatMap(mode => sync.listSyncOrders({ mode: mode }).map(result => {
  const events = sync.replaySync({ mode: mode }, result.order).steps.slice(1).map(step => step.event.operation);
  const secondLoad = events.indexOf('LOAD', events.indexOf('LOAD') + 1);
  return (result.counter === 1) === (secondLoad < events.indexOf('STORE'));
})).filter(same => !same).length);
check(2, '排隊中的Thread不能執行', 'Mutex，順序1122', 3, play('mutex', '1122').error);
check(2, '倒帶不會改到之前的狀態', '無鎖，順序121212，看第0步', { counter: 0, registers: [null, null] }, (() => {
  const first = play('none', '121212').steps[0].state;
  return { counter: first.counter, registers: first.threads.map(thread => thread.register) };
})());
check(2, '各加兩次時的最小值與最大值', '無鎖，924種交錯', [2, 4], (() => {
  const values = sync.listSyncOrders({ mode: 'none', loops: 2 }).map(result => result.counter);
  return [Math.min(...values), Math.max(...values)];
})());

check(2, '不合理的設定要直接拒絕', '不存在的模式；Thread=1、5；次數=0、1.5', 5, refused([
  () => sync.createSync({ mode: 'spin' }),
  () => sync.createSync({ mode: 'none', threads: 1 }),
  () => sync.createSync({ mode: 'none', threads: 5 }),
  () => sync.createSync({ mode: 'none', loops: 0 }),
  () => sync.createSync({ mode: 'none', loops: 1.5 })
]));
check(2, '交錯太多就停下來', '無鎖，兩個Thread各加3次，共48620種', 1, refused([() => sync.listSyncOrders({ mode: 'none', loops: 3 })]));
check(2, '做完之後再按不會有反應', '無鎖，順序1112221', 6, play('none', '1112221').error);

const belady = list('1,2,3,4,1,2,5,1,2,3,4,5');
const book = list('7,0,1,2,0,3,0,4,2,3,0,3,2,1,2,0,1,7,0,1');
const counts = (pages, frames) => ['FIFO', 'LRU', 'OPT', 'CLOCK'].map(algo => algo + ' ' + faults(pages, frames, algo)).join('、');
const ring = (count, flips = 0) => Array.from({ length: count }, (_, i) => (flips >> i & 1 ? [(i + 1) % count, i] : [i, (i + 1) % count]));
const everyRing = [2, 3, 4].flatMap(count => Array.from({ length: 2 ** count }, (_, flips) => ({ count: count, flips: flips, plans: ring(count, flips) })));
const lockRun = (rule, order, plans = ring(2)) => deadlock.replayLocks({ rule: rule, plans: plans }, order.split('').map(Number)).steps;
const lockEnd = steps => steps[steps.length - 1].state;
check(4, '一個人把兩把都拿齊再換人', '沒有規定，A先1號再2號、B先2號再1號，順序111222', { done: true, stuck: false }, (() => {
  const state = lockEnd(lockRun('own', '111222'));
  return { done: deadlock.isLocksDone(state), stuck: deadlock.isLocksStuck(state) };
})());
check(4, '一人先拿一把，互相等', '同一題，順序1212', { stuck: true, cycle: [1, 2] }, (() => {
  const state = lockEnd(lockRun('own', '1212'));
  return { stuck: deadlock.isLocksStuck(state), cycle: deadlock.findWaitCycle(state) };
})());
check(4, '列出全部走法', '兩個人，沒有規定', { orders: 8, stuck: 4 }, (() => {
  const all = deadlock.exploreLocks({ rule: 'own', plans: ring(2) });
  return { orders: all.orders, stuck: all.stuckOrders };
})());
check(4, '大家都先拿號碼小的，一種都不會卡住', '兩個人，全部走法', { orders: 6, stuck: 0 }, (() => {
  const all = deadlock.exploreLocks({ rule: 'same', plans: ring(2) });
  return { orders: all.orders, stuck: all.stuckOrders };
})());
check(4, '圍成一圈才會卡住：只要有一個人方向不一樣就不會', '2到4個人，每個人的順序都試過對調，共28種，不符合的', 0,
  everyRing.filter(item => (deadlock.exploreLocks({ rule: 'own', plans: item.plans }).stuck > 0) !== (item.flips === 0 || item.flips === 2 ** item.count - 1)).length);
check(4, '五種規定都不會全部卡住', '上面28種，各自走完全部的狀態，卡住的', 0,
  ['same', 'all', 'back', 'bank', 'watch'].flatMap(rule => everyRing.filter(item => deadlock.exploreLocks({ rule: rule, plans: item.plans }).stuck > 0)).length);
check(4, '拿不到就放回去，可能會一直重來', '兩個人，各種規定會不會繞圈', { own: false, same: false, all: false, back: true, bank: false, watch: false },
  Object.fromEntries(['own', 'same', 'all', 'back', 'bank', 'watch'].map(rule => [rule, deadlock.exploreLocks({ rule: rule, plans: ring(2) }).loops])));
check(4, '避免：鎖空著也可能先不給', '給之前先算，三個人各拿一把，順序123', { result: 'wait', owner: null, lock: null, safe: true }, (() => {
  const step = lockRun('bank', '123', ring(3))[3];
  return { result: step.event.result, owner: step.event.owner, lock: step.state.owners[2], safe: deadlock.isLocksSafe(step.state) };
})());
check(4, '偵測、復原：圍成一圈就讓一個人退回起點', '卡住了再退回，兩個人，順序1212', { result: 'recover', cycle: [1, 2], freed: [1], given: [{ thread: 1, locks: [1] }] }, (() => {
  const event = lockRun('watch', '1212')[4].event;
  return { result: event.result, cycle: event.cycle, freed: event.freed, given: event.given };
})());
check(4, '活鎖：一直互相讓，一直在動卻沒有人做完', '拿不到就先放回去，兩個人，順序1211221122', { back: 4, done: false, stuck: false, work: 0 }, (() => {
  const run = deadlock.replayLocks({ rule: 'back', plans: [[0, 1], [1, 0]] }, [1, 2, 1, 1, 2, 2, 1, 1, 2, 2]);
  const last = run.steps[run.steps.length - 1].state, events = run.steps.slice(1).map(step => step.event);
  return { back: events.filter(event => event.result === 'back').length, done: deadlock.isLocksDone(last), stuck: deadlock.isLocksStuck(last), work: events.filter(event => event.operation === 'WORK').length };
})());
check(4, '一把鎖最多在一個人手上，兩把都有才能做事', '900題隨機順序的每一步，不符合的', 0, (() => {
  let broken = 0;
  for (const item of fixtures.locks) {
    const { steps } = deadlock.replayLocks(item, item.expected.order);
    steps.slice(1).forEach((step, i) => {
      const { event } = step;
      if (event.operation === 'WORK' && event.locks.some(lock => steps[i].state.owners[lock] !== event.thread)) broken++;
      if (event.result === 'got' && event.locks.some(lock => steps[i].state.owners[lock] !== null)) broken++;
      if (item.rule === 'bank' && !deadlock.isLocksSafe(step.state)) broken++;
    });
  }
  return broken;
})());
check(4, '不合理的設定要直接拒絕', '沒有這種規定；1個人、5個人；兩次都拿同一把；沒有這個號碼', 5, refused([
  () => deadlock.createLocks({ rule: 'nothing', plans: ring(2) }),
  () => deadlock.createLocks({ rule: 'own', plans: [[0, 1]] }),
  () => deadlock.createLocks({ rule: 'own', plans: ring(5) }),
  () => deadlock.createLocks({ rule: 'own', plans: [[0, 0], [1, 0]] }),
  () => deadlock.createLocks({ rule: 'own', plans: [[0, 2], [1, 0]] })
]));
check(4, '和另一套獨立寫的Python逐步比對', '900題隨機順序，六種規定、2到4個人，不一致的題數', 0, fixtures.locks.filter(item => {
  const { steps, error } = deadlock.replayLocks(item, item.expected.order);
  const log = steps.slice(1).map(step => [step.state.owners, step.state.queue.slice().sort()]);
  const done = lockEnd(steps).threads.filter(thread => thread.pc === (item.rule === 'all' ? 2 : 3)).map(thread => thread.id);
  return error !== null || JSON.stringify([log, done]) !== JSON.stringify([item.expected.log, item.expected.done]);
}).length);

check(3, '入門例子', '1,2,3,1,4,1，Frame=3', ['FIFO 5', 'LRU 4'], [ 'FIFO ' + faults(list('1,2,3,1,4,1'), 3, 'FIFO'), 'LRU ' + faults(list('1,2,3,1,4,1'), 3, 'LRU') ]);
check(3, '教科書序列', '7,0,1,2,0,3,0,4,2,3,0,3,2,1,2,0,1,7,0,1，Frame=3', 'FIFO 15、LRU 12、OPT 9、CLOCK 14', counts(book, 3));
check(3, 'LRU比較好的例子', '1,2,1,3,4,1，Frame=3', ['FIFO 5', 'LRU 4'], ['FIFO ' + faults(list('1,2,1,3,4,1'), 3, 'FIFO'), 'LRU ' + faults(list('1,2,1,3,4,1'), 3, 'LRU')]);
check(3, '只改最後一個數字，換FIFO比較好', '1,2,1,3,4,2，Frame=3', ['FIFO 4', 'LRU 5'], ['FIFO ' + faults(list('1,2,1,3,4,2'), 3, 'FIFO'), 'LRU ' + faults(list('1,2,1,3,4,2'), 3, 'LRU')]);
check(3, 'Bélády異常：FIFO的Frame變多，Fault也變多', '1,2,3,4,1,2,5,1,2,3,4,5，Frame=3→4', [{ frames: 3, more: 4, before: 9, after: 10 }], paging.findBelady(paging.faultCurve(belady, 'FIFO', 5)));
check(3, '同一序列LRU沒有異常', '同上，Frame=1到5', [], paging.findBelady(paging.faultCurve(belady, 'LRU', 5)));
check(3, 'Page Fault不一定要置換', '1,2,3，Frame=3', { faults: 3, replacements: 0 }, (() => {
  const result = paging.simulatePaging([1, 2, 3], 3, 'FIFO');
  return { faults: result.faults, replacements: result.replacements };
})());
check(3, '每次存取後的Frame內容', '1,2,3,1,4,1，Frame=3，LRU', '1-- 12- 123 123 143 143',
  paging.simulatePaging(list('1,2,3,1,4,1'), 3, 'LRU').steps.map(step => step.frames.map(page => (page === null ? '-' : page)).join('')).join(' '));
check(3, '輸入錯誤會擋下來', '1,2,a', { error: 'format', value: 'a' }, (() => {
  const result = paging.parseReference('1,2,a');
  return { error: result.error, value: result.value };
})());
check(3, 'OPT的Fault不會比其他三種多', '200組隨機序列', 0, fixtures.paging.filter(item => {
  const best = faults(item.pages, item.frames, 'OPT');
  return ['FIFO', 'LRU', 'CLOCK'].some(algo => faults(item.pages, item.frames, algo) < best);
}).length);
check(3, 'LRU與OPT不會出現Bélády異常', '200組隨機序列，Frame=1到7', 0, fixtures.paging.filter(item =>
  ['LRU', 'OPT'].some(algo => paging.findBelady(paging.faultCurve(item.pages, algo, 7)).length > 0)).length);

check(3, '不合理的輸入要直接拒絕', 'Frame=0、-1、2.5、11；空序列；41個頁號；頁號-1；不存在的演算法', 8, refused([
  () => paging.simulatePaging([1, 2, 3], 0, 'FIFO'),
  () => paging.simulatePaging([1, 2, 3], -1, 'CLOCK'),
  () => paging.simulatePaging([1, 2, 3], 2.5, 'LRU'),
  () => paging.simulatePaging([1, 2, 3], 11, 'LRU'),
  () => paging.simulatePaging([], 3, 'FIFO'),
  () => paging.simulatePaging(new Array(41).fill(1), 3, 'FIFO'),
  () => paging.simulatePaging([1, -1], 3, 'FIFO'),
  () => paging.simulatePaging([1, 2, 3], 3, 'ABC')
]));
check(3, 'FIFO和LRU第一次選得不一樣的地方', '1,2,1,3,4,1，Frame=3', '第5次存取頁4：FIFO換掉1，LRU換掉2', (() => {
  const one = paging.simulatePaging(list('1,2,1,3,4,1'), 3, 'FIFO');
  const two = paging.simulatePaging(list('1,2,1,3,4,1'), 3, 'LRU');
  const at = paging.findFirstDifference(one, two);
  return '第' + (at + 1) + '次存取頁' + one.steps[at].page + '：FIFO換掉' + one.steps[at].evicted + '，LRU換掉' + two.steps[at].evicted;
})());
check(3, '自動找出最短的反例', 'Frame=3，頁號最多4種，FIFO要比LRU少', fixtures.shortest, (() => {
  const found = paging.searchReference({ pageCount: 4, maxLength: 8 }, pages => faults(pages, 3, 'FIFO') < faults(pages, 3, 'LRU'));
  return { length: found.pages.length, tried: found.tried };
})());
check(3, '找太久會自己停', 'Frame=3，最多試500組，找Bélády異常', { pages: null, tried: 500, stopped: true },
  paging.searchReference({ pageCount: 5, maxLength: 12, maxTries: 500 }, pages => faults(pages, 4, 'FIFO') > faults(pages, 3, 'FIFO')));

check(3, '搜尋次數的上限不能被參數調高', 'maxTries=200001，條件永遠不成立', { tried: 200000, stopped: true }, (() => {
  const found = paging.searchReference({ pageCount: 5, maxLength: 12, maxTries: 200001 }, () => false);
  return { tried: found.tried, stopped: found.stopped };
})());

check(3, '第3站用的三題', '3格：121341；121342；123412512345，FIFO、LRU、OPT各拿幾次', [[5, 4, 4], [4, 5, 4], [9, 10, 7]],
  ['1,2,1,3,4,1', '1,2,1,3,4,2', '1,2,3,4,1,2,5,1,2,3,4,5'].map(text => ['FIFO', 'LRU', 'OPT'].map(algo => faults(list(text), 3, algo))));
check(3, '自己選要換掉哪一格', '1,2,1,3,4,1，Frame=3，換掉第1、2、3格', [5, 4, 4], [0, 1, 2].map(frame => paging.replayPaging(list('1,2,1,3,4,1'), 3, [frame, frame]).faults));
check(3, '還沒選就停在那裡等', '1,2,1,3,4,1，Frame=3，還沒選', { waiting: 4, faults: 3, frames: [1, 2, 3] }, (() => {
  const found = paging.replayPaging(list('1,2,1,3,4,1'), 3, []);
  return { waiting: found.waiting, faults: found.faults, frames: found.frames };
})());
check(3, '選了不存在的格子要拒絕', 'Frame=3，選第4格、第-1格、第1.5格', 3, refused([3, -1, 1.5].map(frame => () => paging.replayPaging(list('1,2,1,3,4,1'), 3, [frame, frame]))));
check(3, '照演算法選的格子自己搬一次，每一步都要一樣', fixtures.paging.length + '題隨機序列×FIFO、LRU、OPT、CLOCK，不一致的題數', 0, fixtures.paging.filter(item => ['FIFO', 'LRU', 'OPT', 'CLOCK'].some(algo => {
  const auto = paging.simulatePaging(item.pages, item.frames, algo);
  const mine = paging.replayPaging(item.pages, item.frames, auto.steps.filter(step => step.evicted !== null).map(step => step.frame));
  return mine.waiting !== null || JSON.stringify(mine.steps.map(step => [step.hit, step.evicted, step.frames, step.faults])) !== JSON.stringify(auto.steps.map(step => [step.hit, step.evicted, step.frames, step.faults]));
})).length);
check(3, '第3站說「最少7次」，把所有搬法都試過', '1,2,3,4,1,2,5,1,2,3,4,5，Frame=3，每次都試3種選法', 7, (() => {
  const pages = list('1,2,3,4,1,2,5,1,2,3,4,5');
  let least = Infinity;
  const visit = picks => {
    const found = paging.replayPaging(pages, 3, picks);
    if (found.waiting === null) { least = Math.min(least, found.faults); return; }
    for (const frame of [0, 1, 2]) visit(picks.concat(frame));
  };
  visit([]);
  return least;
})());

let mismatch = 0;
for (const item of fixtures.schedules) {
  const result = simulateSchedule(item.jobs, item);
  const actual = [result.rows.map(row => [row.id, row.finish, row.turnaround, row.waiting, row.response]), result.switches, result.total];
  if (JSON.stringify(actual) !== JSON.stringify([item.expected.rows, item.expected.switches, item.expected.total])) mismatch++;
}
check(1, '和另一套獨立寫的Python比對', fixtures.schedules.length + '題隨機排程，不一致的題數', 0, mismatch);

mismatch = 0;
for (const item of fixtures.sync) {
  if (last(sync.replaySync({ mode: 'none' }, item.order)) !== item.expected) mismatch++;
}
check(2, '和另一套獨立寫的Python比對', '20種交錯，不一致的題數', 0, mismatch);

mismatch = 0;
for (const item of fixtures.paging) {
  for (const algo of Object.keys(item.expected)) {
    const actual = paging.simulatePaging(item.pages, item.frames, algo).steps.map(step =>
      [step.hit, step.evicted, step.frames.filter(page => page !== null).sort((a, b) => a - b)]);
    if (JSON.stringify(actual) !== JSON.stringify(item.expected[algo])) mismatch++;
  }
}
check(3, '和另一套獨立寫的Python逐步比對', fixtures.paging.length * 4 + '題隨機序列，不一致的題數', 0, mismatch);

const NET = { twice: '11011111100110', long: '111111000001111', slow: '10', cut: '0000' };
const bits = text => [...text].map(Number);
const film = (net, total, slots, start) => buffer.simulateBuffer({ net: bits(net), total: total, slots: slots, start: start });
const brief = result => [result.stalls, result.waited, result.end];
const line = result => result.steps.map(step => (step.play === 'save' ? '存' : step.play === 'wait' ? '等' : step.play)).join(' ');
check(5, '按下去就播：轉圈2次，一共等3秒，第14秒播完', '10段、3格、先等1秒', '存 1 2 等 3 4 5 6 7 8 等 等 9 10', line(film(NET.twice, 10, 3, 1)));
check(5, '先等1到8秒：轉圈幾次、等幾秒、第幾秒播完', '同一張網路時間表，10段、3格', [[2, 3, 14], [1, 2, 14], [1, 1, 14], [0, 0, 14], [1, 1, 16], [1, 1, 17], [2, 2, 19], [2, 2, 20]], [1, 2, 3, 4, 5, 6, 7, 8].map(start => brief(film(NET.twice, 10, 3, start))));
check(5, '同時做到「不轉圈」和「最早播完」的，只有先等4秒', '先等1到20秒全部試過', [4], Array.from({ length: 20 }, (_, i) => i + 1).filter(start => { const show = film(NET.twice, 10, 3, start); return show.finished && show.stalls === 0 && show.end === 14; }));
check(5, '先等3秒：第9段第12秒才下載好，可是第12秒就要播', '轉圈的秒數、缺哪一段、那一段哪一秒下載好', [12, 9, 12], (({ stall, missing, came }) => [stall, missing, came])(buffer.explainBuffer(film(NET.twice, 10, 3, 3))));
check(5, '先等5秒：第5秒沒地方放，第10段從第13秒變成第15秒才下載好', '浪費的秒數、轉圈的秒數、第10段下載好的秒數（先等4秒、先等5秒）', [[5], 15, 13, 15], (() => {
  const came = start => film(NET.twice, 10, 3, start).steps.find(step => step.got === 10).second;
  const why = buffer.explainBuffer(film(NET.twice, 10, 3, 5));
  return [why.lost, why.stall, came(4), came(5)];
})());
check(5, '先等4秒：過了4秒、下載3段、斷線1秒', '前4秒', [4, 3, 1], (() => { const steps = film(NET.twice, 10, 3, 4).steps.slice(0, 4); return [steps.length, steps.filter(step => step.got).length, steps.filter(step => step.link === 'cut').length]; })());
check(5, '斷5秒：3格存滿、6格存滿、12格', '10段', [[1, 3, 16], [0, 0, 16], [0, 0, 16]], [[3, 3], [6, 6], [12, 6]].map(([slots, start]) => brief(film(NET.long, 10, slots, start))));
check(5, '每2秒才來一段：按下去就播，3格和12格一模一樣', '10段、先等1秒', [[9, 9, 20], line(film(NET.slow, 10, 3, 1))], [brief(film(NET.slow, 10, 12, 1)), line(film(NET.slow, 10, 12, 1))]);
check(5, '每2秒才來一段：先等10秒就不轉圈，最少要5格', '10段，1到12格全部試過', 5, Array.from({ length: 12 }, (_, i) => i + 1).find(slots => film(NET.slow, 10, slots, 10).stalls === 0));

check(5, '網路時間表走完，就從頭再走一次', '時間表10，5段、2格、先等1秒', '存 1 等 2 等 3 等 4 等 5', line(film('10', 5, 2, 1)));
check(5, '整張都是斷的：播不完，也不會一直跑下去', '時間表0000，3段、先等2秒', ['offline', false, 4, 1, 2], (({ reason, finished, end, stalls, waited }) => [reason, finished, end, stalls, waited])(film(NET.cut, 3, 3, 2)));
check(5, '超過40秒就先停，標示還沒播完', '20秒只通1秒，12段', ['long', false, 40], (({ reason, finished, end }) => [reason, finished, end])(film('10000000000000000000', 12, 3, 1)));
check(5, '連續等好幾秒只算轉圈1次', '時間表10000，2段、先等1秒', [1, 4, 7], brief(film('10000', 2, 3, 1)));
check(5, '格子比影片還多、先存比整支影片還久，都不會出錯', '3段、12格、先等20秒', [[0, 0, 23], 0], (show => [brief(show), show.lost])(film('1', 3, 12, 20)));
check(5, '不合理的輸入會擋下來', '空的時間表、時間表有2、0格、13段、先等0秒', 5, refused([() => film('', 3, 3, 1), () => film('12', 3, 3, 1), () => film('1', 3, 0, 1), () => film('1', 13, 3, 1), () => film('1', 3, 3, 0)]));

const hand = (ops, slots = 3) => buffer.replayBuffer(ops, slots, 10).steps;
check(5, '自己按：空了再播就是在等', '下載、播放、播放', [1, 'wait'], hand(['put', 'get', 'get']).slice(1).map(step => step.play));
check(5, '自己按：滿了再下載，下載停住，格子裡的都還在', '下載4次', ['full', [1, 2, 3], 4], (step => [step.link, step.tray, step.next])(hand(['put', 'put', 'put', 'put'])[3]));
check(5, '自己按：播放在等，下載一放好它就自己接著播', '播放、下載', [['get', 'wait'], ['put', null], ['get', 1]], hand(['get', 'put']).map(step => [step.op, step.play]));
check(5, '自己按：下載在等，播放一拿走它就自己接著放', '下載4次、播放1次', [4, 2, 3], hand(['put', 'put', 'put', 'put', 'get']).slice(-1)[0].tray);
check(5, '自己按：滿了硬放會蓋掉還沒播的第1段', '下載3次、硬放、播放3次', [1, [4, 2, 3]], (steps => [steps[3].over, steps.slice(4).map(step => step.play)])(hand(['put', 'put', 'put', 'force', 'get', 'get', 'get'])));
check(5, '格子輪流用：放的位置和播的位置各走各的', '下載3次、播放1次、下載1次', [[4, 2, 3], 1, 1], (step => [step.tray, (step.write + 1) % 3, step.read])(hand(['put', 'put', 'put', 'get', 'put'])[4]));

const again = hand(['put', 'put', ...Array.from({ length: 8 }, () => ['get', 'put']).flat(), 'get', 'get', 'get']);
check(5, '10段都播完之後再按播放：是結束，不是在等第11段', '開頭2段，播放和下載輪流8次，再播放3次', ['end', null, 10, null, true], (step => [step.play, step.playing, step.shown, step.next, step.ended])(again.slice(-1)[0]));
const plays = Array.from({ length: 4096 }, (_, n) => ['put', 'put', ...Array.from({ length: 12 }, (_, i) => (n >> i & 1 ? 'put' : 'get'))]);
const short = plays.map(ops => buffer.replayBuffer(ops, 3, 6).steps);
check(5, '四種狀態分得清楚：空了還有得下載、滿了還有得下載、下載完還沒播完、全部播完', '6段，後面12個動作的4096種按法全部跑過，每一步都檢查，出錯的步數', 0, short.reduce((wrong, steps) => wrong + steps.filter((step, i) => {
  const all = step.tray.filter(Boolean).length, after = steps[i + 1];
  if (step.next !== null && step.next > 6) return true;
  if (step.loaded !== (step.next === null) || step.ended !== (step.next === null && all === 0)) return true;
  if (step.play === 'wait') return all > 0 || step.next === null;
  if (step.play === 'end') return !step.ended;
  if (step.link === 'full') return all < 3 || step.next === null;
  if (step.playing === 'wait' && all > 0) return !(after && after.auto && typeof after.play === 'number');
  if (step.blocked && all < 3) return !(after && after.auto && after.link === 'down');
  return false;
}).length, 0));
check(5, '播完以後不管再按什麼，都不會再出現等待', '同樣4096種按法', 0, short.filter(steps => { const at = steps.findIndex(step => step.ended); return at >= 0 && steps.slice(at).some(step => step.play === 'wait' || step.playing === 'wait' || step.link === 'full' || step.link === 'down'); }).length);

const cards = (moves, slots = 3, total = 10) => buffer.replayCards([...moves], slots, total).steps;
const place = step => [step.empties, step.fulls, step.hands.d === null ? 0 : 1, step.hands.p === null ? 0 : 1];
check(5, '牌子：下載和播放各做一輪，牌從空位牌、手上、片段牌、手上，再回到空位牌', '下載3個動作、播放3個動作（空位牌、片段牌、下載手上、播放手上）', [[2, 0, 1, 0], [2, 0, 1, 0], [2, 1, 0, 0], [2, 0, 0, 1], [2, 0, 0, 1], [3, 0, 0, 0]], cards('dddppp').map(place));
check(5, '牌子：放片段之前手上一定有空位牌，拿片段之前手上一定有片段牌', '下載、播放各做一輪', [true, true], [(step => step.hands.d !== null && step.got === 1)(cards('dd')[1]), (step => step.hands.p !== null && step.play === 1)(cards('dddpp')[4])]);
check(5, '牌子：空位牌拿完，下載停下來等，不會放進去', '下載4輪', ['wait', true, 0, 3, [1, 2, 3]], (step => [step.kind, step.blocked, step.empties, step.fulls, step.tray])(cards('DDDD').slice(-1)[0]));
check(5, '牌子：播放交回空位牌，正在等的下載馬上拿到，自己把那一輪做完', '下載4輪、播放1輪', ['d', [0, 3, 0, 0], [4, 2, 3], ['work', 'give']], (steps => { const at = steps.findIndex(step => step.wake); return [steps[at].wake, place(steps[steps.length - 1]), steps[steps.length - 1].tray, steps.slice(at + 1).map(step => step.kind)]; })(cards('DDDDP')));
check(5, '牌子：反過來，片段牌拿完，播放停下來等，下載交牌就醒', '播放1輪、下載1輪', [['wait', true], 'p', 1], (steps => [[steps[0].kind, steps[0].playing === 'wait'], steps.find(step => step.wake).wake, steps[steps.length - 1].shown])(cards('PD')));
check(5, '牌子：全部播完之後，播放沒有事可以做，不是在等', '2段：下載2輪、播放3輪', ['rest', false, true], (step => [step.kind, step.waits.p, step.ended])(cards('DDPPP', 3, 2).slice(-1)[0]));
const walks = Array.from({ length: 16384 }, (_, n) => Array.from({ length: 14 }, (_, i) => (n >> i & 1 ? 'd' : 'p')).join('')).map(moves => cards(moves, 2, 3)).flat();
check(5, '牌子：桌上的牌加手上的牌，永遠等於格數；片段照順序，沒有蓋掉也沒有少', '2格3段，14個動作的16384種順序全部跑過，每一步都檢查，出錯的步數', 0, walks.filter(step => place(step).reduce((a, b) => a + b) !== 2 || step.count > 2 || (step.got !== null && step.had[step.to] !== null) || (step.play !== null && step.play !== step.shown) || (step.from !== null && step.had.some(item => item !== null && item < step.play)) || (step.waits.d && step.empties > 0) || (step.waits.p && step.fulls > 0) || (step.ended && (step.waits.p || step.waits.d))).length);
const honest = step => step.tray.filter(item => item === null).length === step.empties + (step.at.d === 1 ? 1 : 0) + (step.at.p === 2 ? 1 : 0) && step.count === step.fulls + (step.at.d === 2 ? 1 : 0) + (step.at.p === 1 ? 1 : 0);
const walks3 = Array.from({ length: 4096 }, (_, n) => Array.from({ length: 12 }, (_, i) => (n >> i & 1 ? 'd' : 'p')).join('')).map(moves => cards(moves, 3, 5)).flat();
check(5, '牌子：看得到的空格＝空位牌堆＋拿了牌還沒放的＋取走了還沒還牌的，段數也對得起來', '2格3段14個動作16384種、3格5段12個動作4096種，每一步都檢查，出錯的步數', [0, 0], [walks, walks3].map(list => list.filter(step => !honest(step)).length));
check(5, '牌子：空格數跟空位牌堆的張數真的會不一樣，不能寫成一定一樣', '下載拿了牌還沒放：空格、空位牌堆', [3, 2], (step => [step.tray.filter(item => item === null).length, step.empties])(cards('d')[0]));
const can = (moves, who) => { const before = cards(moves), after = cards(moves + who); return after.length === before.length ? '在等' : ({ take: '拿牌', work: '放或取', give: '交牌', wait: '停下來等', rest: '沒事了' })[after[before.length].kind]; };
const scene = moves => { const list = cards(moves), step = list[list.length - 1] || { tray: [null, null, null], empties: 3, fulls: 0, hands: { d: null, p: null } }; return [step.tray.filter(item => item === null).length, step.empties, step.fulls, step.hands.d === null ? 0 : 1, step.hands.p === null ? 0 : 1, can(moves, 'd'), can(moves, 'p')]; };
for (const [name, moves, want] of [
  ['1 三格全空，沒有人拿牌', '', [3, 3, 0, 0, 0, '拿牌', '停下來等']],
  ['2 下載拿了空位牌，還沒放進去', 'd', [3, 2, 0, 1, 0, '放或取', '停下來等']],
  ['3 已經放進去，片段牌還沒交', 'dd', [2, 2, 0, 1, 0, '交牌', '停下來等']],
  ['4 片段牌交出去了', 'ddd', [2, 2, 1, 0, 0, '拿牌', '拿牌']],
  ['5 播放拿了片段牌，還沒取走', 'dddp', [2, 2, 0, 0, 1, '拿牌', '放或取']],
  ['6 取走片段，空位牌還沒還', 'dddpp', [3, 2, 0, 0, 1, '拿牌', '交牌']],
  ['7 空位牌一還，等著的下載馬上拿到', 'DDDDppp', [1, 0, 2, 1, 0, '放或取', '拿牌']],
  ['8 10段全部播完', 'DP'.repeat(10), [3, 3, 0, 0, 0, '沒事了', '沒事了']]
]) check(5, '牌子的8種狀態：' + name, '空格、空位牌堆、片段牌堆、下載手上、播放手上、下載下一個能做的事、播放下一個能做的事', want, scene(moves));

const random = fixtures.films.map(([net, total, slots, start]) => film(net, total, slots, start));
check(5, '不管怎麼設定，段落都照順序、不重複、不會少', random.length + '題隨機，出錯的題數', 0, random.filter((show, i) => { const seen = show.steps.map(step => step.play).filter(Number.isInteger); return seen.some((n, at) => n !== at + 1) || (show.finished && seen.length !== fixtures.films[i][1]); }).length);
check(5, '暫存區不會放超過格數，也不會變成負的', random.length + '題隨機，每一秒都檢查', 0, random.filter((show, i) => show.steps.some(step => step.count < 0 || step.count > fixtures.films[i][2] || step.count !== step.tray.filter(Boolean).length)).length);
check(5, '晚一點開始，不會反而早播完', '1000題隨機，每題都和先等1秒的比', 0, fixtures.films.slice(0, 1000).filter(([net, total, slots, start], i) => random[i].finished && film(net, total, slots, 1).end > random[i].end).length);
check(5, '同一秒開始播，多給一格不會更晚播完，也不會等更久', '1000題隨機', 0, fixtures.films.slice(0, 1000).filter(([net, total, slots, start], i) => { if (slots === 12 || !random[i].finished) return false; const more = film(net, total, slots + 1, start); return more.end > random[i].end || more.waited > random[i].waited; }).length);
mismatch = 0;
fixtures.films.forEach(([, , , , [stalls, waited, end, wasted, seen]], i) => {
  const show = random[i], mine = show.steps.map(step => (step.play === 'save' ? 's' : step.play === 'wait' ? 'w' : step.play));
  if (JSON.stringify([stalls, waited, end, wasted, seen]) !== JSON.stringify([show.stalls, show.waited, show.end, show.steps.filter(step => step.link === 'full').map(step => step.second), mine])) mismatch++;
});
check(5, '和另一套獨立寫的Python逐秒比對', fixtures.films.length + '題隨機，不一致的題數', 0, mismatch);

const slow = (slots, start, each = 2, total = 10) => buffer.simulateBuffer({ net: [1], total: total, slots: slots, start: start, each: each });
check(5, '很慢的網路：每2秒下載好1段，第1段第2秒才好', '10段，前6秒哪一秒下載好', [null, 1, null, 2, null, 3], slow(12, 2).steps.slice(0, 6).map(step => step.got));
check(5, '很慢的網路：3格先等2秒、12格先等2秒、3格先等11秒、4格先等11秒、5格先等11秒、12格先等11秒', '途中等幾秒、第幾秒播完', [[9, 21], [9, 21], [4, 25], [2, 23], [0, 21], [0, 21]], [[3, 2], [12, 2], [3, 11], [4, 11], [5, 11], [12, 11]].map(([slots, start]) => (({ waited, end }) => [waited, end])(slow(slots, start))));
check(5, '很慢的網路：先等11秒，至少要5格途中才不會轉圈', '10段，1到12格全部試過', [5, 6, 7, 8, 9, 10, 11, 12], Array.from({ length: 12 }, (_, i) => i + 1).filter(slots => slow(slots, 11).stalls === 0));
check(5, '很慢的網路：4格以下，不管先等幾秒途中都會轉圈', '1到4格，先等1到20秒全部試過', 0, [1, 2, 3, 4].reduce((sum, slots) => sum + Array.from({ length: 20 }, (_, i) => slow(slots, i + 1)).filter(show => show.stalls === 0).length, 0));
check(5, '很慢跟斷線分得開：從頭到尾沒有一秒是斷線，也看得出下載到一半', '3格、先等2秒', [0, ['load', 'down'], [0, .5], [.5, 1]], (show => [show.steps.filter(step => step.link === 'cut').length, show.steps.slice(0, 2).map(step => step.link), show.steps[0].part, show.steps[1].part])(slow(3, 2)));
check(5, '下載到一半斷線，進度停在那裡，通了再接著下載', '時間表1001，3段、3格、先等1秒、每段2秒', ['load', 'cut', 'cut', 'down'], buffer.simulateBuffer({ net: [1, 0, 0, 1], total: 3, slots: 3, start: 1, each: 2 }).steps.slice(0, 4).map(step => step.link));
const slice = (setup, from, to) => buffer.simulateBuffer(Object.assign({ net: [1], total: 5, slots: 3, start: 20, each: 2 }, setup)).steps.slice(from - 1, to).map(step => [step.link, step.part[0], step.part[1], step.count, step.play]);
check(5, '下載一半：位子滿了，下一段還是可以先下載一半，不佔位子', '3格、每段2秒，第7、8、9秒（網路、從幾成、到幾成、存幾段、播放）', [['load', 0, .5, 3, 'save'], ['full', .5, .5, 3, 'save'], ['full', .5, .5, 3, 'save']], slice({}, 7, 9));
check(5, '下載一半：播放剛好空出位子，同一秒就能下載完放進去', '先等7秒，第7、8秒', [['load', 0, .5, 3, 'save'], ['down', .5, 1, 3, 1]], slice({ start: 7 }, 7, 8));
check(5, '下載一半：剛好斷線，已經下載的一半留著，也不會跑進暫存區', '第2到4秒斷線，第1到4秒', [['load', 0, .5, 0, 'save'], ['cut', .5, .5, 0, 'save'], ['cut', .5, .5, 0, 'save'], ['cut', .5, .5, 0, 'save']], slice({ net: [1, 0, 0, 0, 1] }, 1, 4));
check(5, '下載一半：網路恢復，從剩下的一半接著下載，不用重來', '第2到4秒斷線，第5、6秒', [['down', .5, 1, 1, 'save'], ['load', 0, .5, 1, 'save']], slice({ net: [1, 0, 0, 0, 1] }, 5, 6));
check(5, '下載一半：最後一段遇到位子滿了，等播放拿走一段才放得進去', '4段、3格、先等9秒，第8到11秒', [['full', .5, .5, 3, 'save'], ['full', .5, .5, 3, 'save'], ['down', .5, 1, 3, 1], ['rest', 0, 0, 2, 2]], slice({ total: 4, start: 9 }, 8, 11));
check(5, '下載一半：全部下載好了還沒播，網路是沒事做，不是滿了在等', '3段、3格、先等8秒，第6到8秒', [['down', .5, 1, 3, 'save'], ['rest', 0, 0, 3, 'save'], ['rest', 0, 0, 3, 'save']], slice({ total: 3, start: 8 }, 6, 8));
check(5, '下載一半：播完最後一段就停，沒有剩下的，也沒有多算一秒', '3段、3格、先等6秒（播完了、第幾秒、剩幾段、轉圈幾次）', [true, 9, 0, 0], (show => [show.finished, show.end, show.steps[show.end - 1].count, show.stalls])(buffer.simulateBuffer({ net: [1], total: 3, slots: 3, start: 6, each: 2 })));
check(5, '下載一半：太久還播不完，算到上限就停，寫得出原因', '12段、每段5秒，跟同一題通1秒斷9秒', [[false, 'long', 40], [false, 'long', 40]], [[1], [1, 0, 0, 0, 0, 0, 0, 0, 0, 0]].map(net => (show => [show.finished, show.reason, show.end])(buffer.simulateBuffer({ net: net, total: 12, slots: 3, start: 1, each: 5 }))));
check(5, '下載一半：還沒好的部分從來不會算進暫存區', fixtures.slow.length + '題隨機，每一秒：存的段數＝下載好的－播過的，出錯的題數', 0, fixtures.slow.filter(([net, total, slots, start, each]) => { let got = 0; return buffer.simulateBuffer({ net: bits(net), total: total, slots: slots, start: start, each: each }).steps.some(step => { if (step.link === 'down') got++; return step.count !== got - step.shown || (step.part[1] === 1) !== (step.link === 'down'); }); }).length);
const late = setup => { const why = buffer.explainWait(buffer.simulateBuffer(Object.assign({ net: [1], total: 10, slots: 3 }, setup))); return [why.had, why.since, why.extra, why.full, why.cut, why.load, why.rest]; };
const cutFive = [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1];
for (const [name, setup, want] of [
  ['有網路，可是滿了', { slots: 3, start: 6, net: cutFive }, [3, 3, 3, [4, 5, 6], [], [], []]],
  ['還有空位，可是斷線', { slots: 12, start: 8, net: cutFive }, [6, 6, 2, [], [7, 8], [], []]],
  ['位子剛好滿，可是那幾秒是斷線，不能說成滿了', { slots: 6, start: 9, net: cutFive }, [6, 6, 3, [], [7, 8, 9], [], []]],
  ['先滿，後面才斷線，兩種都要說', { slots: 3, start: 9, net: cutFive }, [3, 3, 6, [4, 5, 6], [7, 8, 9], [], []]],
  ['整部都下載好了', { slots: 5, total: 3, start: 6 }, [3, 3, 3, [], [], [], [4, 5, 6]]],
  ['下一段還沒下載完', { slots: 5, each: 3, start: 5 }, [1, 3, 2, [], [], [4, 5], []]],
  ['沒有多等', { slots: 6, start: 6, net: cutFive }, [6, 6, 0, [], [], [], []]],
  ['一段都沒有下載到', { slots: 3, start: 2, net: [0] }, [0, 0, 2, [], [1, 2], [], []]]
]) check(5, '多等的那幾秒：' + name, '存幾段、第幾秒存到、多等幾秒、滿了、斷線、還沒下載完、都下載好了', want, late(setup));
check(5, '每段1秒，和原本沒有這個設定的時候一模一樣', '2000題隨機，不一樣的題數', 0, fixtures.films.filter(([net, total, slots, start], i) => JSON.stringify(buffer.simulateBuffer({ net: bits(net), total: total, slots: slots, start: start, each: 1 })) !== JSON.stringify(random[i])).length);
check(5, '不合理的下載秒數會擋下來', '0秒、6秒、1.5秒', 3, refused([() => slow(3, 1, 0), () => slow(3, 1, 6), () => slow(3, 1, 1.5)]));
mismatch = 0;
fixtures.slow.forEach(([net, total, slots, start, each, want]) => {
  const show = buffer.simulateBuffer({ net: bits(net), total: total, slots: slots, start: start, each: each }), pick = link => show.steps.filter(step => step.link === link).map(step => step.second);
  if (JSON.stringify(want) !== JSON.stringify([show.stalls, show.waited, show.end, pick('full'), pick('load'), show.steps.map(step => (step.play === 'save' ? 's' : step.play === 'wait' ? 'w' : step.play))])) mismatch++;
});
check(5, '每段要下載1到5秒，和另一套獨立寫的Python逐秒比對', fixtures.slow.length + '題隨機，不一致的題數', 0, mismatch);

const titles = { 1: '第1站：CPU排程', 2: '第2站：程序同步', 4: '第2站延伸：死結', 3: '第3站：頁面置換', 5: '第4站：暫存區' };
const failed = rows.filter(row => !row.pass);
let report = '# 自動測試結果\n\n執行方式：`node tests/run.js`\n\n共' + rows.length + '項，通過' + (rows.length - failed.length) + '項。\n';
for (const task of [1, 2, 4, 3, 5]) {
  report += '\n## ' + titles[task] + '\n\n| 測試 | 參數 | 預期 | 實際 | 結果 |\n|---|---|---|---|---|\n';
  for (const row of rows.filter(item => item.task === task)) {
    report += '| ' + [row.name, row.input, row.expected, row.actual, row.pass ? '通過' : '**失敗**'].join(' | ') + ' |\n';
  }
}
fs.writeFileSync(path.join(__dirname, 'algorithm-results.md'), report);

for (const row of rows) console.log((row.pass ? 'PASS' : 'FAIL') + '  ' + titles[row.task].split('：')[0] + '  ' + row.name + (row.pass ? '' : '\n      預期 ' + row.expected + '\n      實際 ' + row.actual));
console.log('\n' + rows.length + '項，失敗' + failed.length + '項');
process.exit(failed.length ? 1 : 0);
