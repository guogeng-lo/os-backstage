/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const ALGO_INFO = {
  FCFS: { plain: '先來先做', term: 'FCFS', long: 'First-Come, First-Served', rule: '誰先到就先做誰，做完才換下一個。', ask: '照先後順序做，誰會等最久？', line: '等著的工作，左邊的先做' },
  SJF: { plain: '短的先做', term: 'SJF', long: 'Shortest Job First', rule: 'CPU空出來時挑最短的，開始做之後就不換人。', ask: '每次都挑最短的，誰會等最久？', line: '等著的工作，挑最短的先做' },
  SRTF: { plain: '短的可以插隊', term: 'SRTF', long: 'Shortest Remaining Time First', rule: '有新工作到就重新比，誰剩下的最少就先做誰。', ask: '短的晚一點才到，可以插隊嗎？', line: '等著的工作，挑剩最少的先做' },
  RR: { plain: '輪流做', term: 'RR', long: 'Round Robin', rule: '每個人最多連續做幾秒，時間到就回去排隊。', ask: '每個人輪流做一點，誰會先做完？', line: '等著的工作，左邊的先輪到' },
  MANUAL: { plain: '我自己排', term: '', long: '', rule: '有工作做完或有新工作到，就由你決定下一個做誰。', ask: '由你來挑，能不能讓大家少等一點？', line: '等著的工作，由你挑下一個' }
};

const joinIds = ids => (ids.length < 3 ? ids.join('和') : ids.slice(0, -1).join('、') + '和' + ids[ids.length - 1]);

function explainPick(pick, step, setup) {
  const jobs = setup.jobs;
  const algo = setup.algo;
  const job = id => jobs.find(item => item.id === id);
  const others = pick.from.filter(id => id !== pick.id);
  if (others.length === 0) return job(pick.id).arrival === step.time ? pick.id + '一到就能做，不用等。' : '剛才只剩' + pick.id + '在等，現在輪到它。';
  if (algo === 'MANUAL') return '這是你選的。';

  if (algo === 'FCFS') {
    const sameTime = others.filter(id => job(id).arrival === job(pick.id).arrival);
    if (sameTime.length) return joinIds([pick.id].concat(sameTime)) + '同時到，照輸入的順序，先輪到' + pick.id + '。';
    return '在等的裡面' + pick.id + '最早到，先輪到它。';
  }
  if (algo === 'RR') return pick.id + '排第一個，輪到它，最多做' + setup.quantum + '秒。';

  const same = others.filter(id => step.left[id] === pick.left);
  const what = algo === 'SJF' ? '要' : '剩';
  if (same.length) {
    const together = same.every(id => job(id).arrival === job(pick.id).arrival);
    return joinIds([pick.id].concat(same)) + '都' + what + pick.left + '秒，' + (together ? '又同時到，照輸入的順序，' : '一樣短，照排隊的順序，') + '先輪到' + pick.id + '。';
  }
  return pick.id + '只' + what + pick.left + '秒，在等的裡面最短，先輪到它。';
}

function explainArrival(ids, step, setup) {
  const now = step.running || step.next;
  const algo = setup.algo;
  const title = joinIds(ids) + '到了，先排隊';
  if (step.running === null) return { title: title, why: 'CPU正在換成' + now + '，開始換之後要先換完。' };
  if (algo === 'FCFS') return { title: title, why: 'CPU正在做' + now + '，做完之前不會換人。' };
  if (algo === 'RR') return { title: title, why: now + '這一輪的時間還沒用完，先讓它做完這一輪。' };
  if (algo === 'MANUAL') return { title: title, why: '你讓' + now + '繼續做。' };
  const shortest = ids.reduce((best, id) => (step.left[id] < step.left[best] ? id : best), ids[0]);
  if (algo === 'SJF') {
    if (step.left[shortest] < step.left[now]) return { title: title, why: shortest + '只要' + step.left[shortest] + '秒，比' + now + '剩下的' + step.left[now] + '秒短，但這種排法開始做就不會中途換人。' };
    return { title: title, why: 'CPU正在做' + now + '，要等它做完才會再挑一次。' };
  }
  if (step.left[shortest] === step.left[now]) return { title: title, why: shortest + '和' + now + '都剩' + step.left[now] + '秒，一樣長就不換。' };
  return { title: title, why: shortest + '要' + step.left[shortest] + '秒，比' + now + '剩下的' + step.left[now] + '秒長，不用換。' };
}

function explainEnd(result, setup) {
  const longest = result.rows.reduce((best, row) => (row.waiting > best.waiting ? row : best), result.rows[0]);
  const burst = setup.jobs.find(job => job.id === longest.id).burst;
  let why = '每個工作一到就能做，都沒有等。';
  if (longest.waiting > burst) why = longest.id + '只要做' + burst + '秒，卻等了' + longest.waiting + '秒。';
  else if (longest.waiting > 0) why = '等最久的是' + longest.id + '，等了' + longest.waiting + '秒。';
  return { title: '全部做完了', why: why };
}

function explainStep(result, time, setup) {
  const step = result.steps[time];
  const find = type => step.events.find(event => event.type === type);
  const finish = find('finish');
  const expire = find('expire');
  const arrive = find('arrive');
  const preempt = find('preempt');
  const pick = find('pick');
  const late = find('late');

  if (step.running === null && step.next === null && step.queue.length === 0) {
    const coming = setup.jobs.filter(job => job.arrival > time).sort((a, b) => a.arrival - b.arrival)[0];
    if (!coming) return explainEnd(result, setup);
    return { title: finish ? finish.id + '做完了，CPU先空著' : 'CPU現在沒有事做', why: '下一個工作' + coming.id + '要到第' + coming.arrival + '秒才會到。' };
  }
  if (late && setup.algo === 'MANUAL') return { title: '你又改成先做' + late.by, why: '剛剛已經換好了，所以要再換一次。' };
  if (late) return { title: '換到一半，更短的' + late.by + '到了', why: '這個模擬器規定開始換就要換完，換完再重新比一次，所以又要多換一次。' };
  if (preempt) {
    if (setup.algo === 'MANUAL') return { title: '你讓' + preempt.by + '插隊', why: preempt.id + '還剩' + preempt.left + '秒，回去排隊。' };
    return { title: preempt.by + '插隊，換它先做', why: preempt.by + '只要' + preempt.byLeft + '秒，比' + preempt.id + '剩下的' + preempt.left + '秒短，' + preempt.id + '回去排隊。' };
  }
  if (expire) {
    if (expire.alone) return { title: expire.id + '的時間用完了，沒有人在排隊', why: '所以' + expire.id + '再做一輪。' };
    if (pick && pick.id === expire.id) {
      return { title: expire.id + '的時間剛好用完，' + joinIds(arrive.ids) + '也剛好到', why: '依照目前的設定，' + expire.id + '先回到隊伍，排在' + joinIds(arrive.ids) + '前面，所以這一輪還是' + expire.id + '。' };
    }
    const back = expire.id + '做了' + setup.quantum + '秒，還剩' + step.left[expire.id] + '秒，回到隊伍最後面。';
    const tie = arrive ? joinIds(arrive.ids) + '剛好同時到，' + (setup.newFirst === false ? '這裡設定讓換下來的先排。' : '這裡設定讓新到的先排。') : '';
    return { title: expire.id + '的時間用完了，換' + pick.id, why: back + tie };
  }
  if (finish && pick) return { title: finish.id + '做完了，換' + pick.id, why: explainPick(pick, step, setup) };
  if (pick) return { title: time === 0 || step.queue.length ? '先做' + pick.id : pick.id + '到了，馬上就做', why: explainPick(pick, step, setup) };
  if (arrive) return explainArrival(arrive.ids, step, setup);
  return { title: '正在做' + (step.running || step.next), why: '' };
}

if (typeof module !== 'undefined') module.exports = { ALGO_INFO: ALGO_INFO, explainStep: explainStep, explainPick: explainPick, joinIds: joinIds };
