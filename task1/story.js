/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const CPU_JOBS = [
  { id: 'P1', kind: 'film', name: '影片', arrival: 0, burst: 24 },
  { id: 'P2', kind: 'image', name: '圖片', arrival: 0, burst: 3 },
  { id: 'P3', kind: 'zip', name: '解壓縮', arrival: 0, burst: 3 }
];
const CROWD = [CPU_JOBS[0], CPU_JOBS[1], CPU_JOBS[2],
  { id: 'P4', kind: 'extra', name: '新工作', arrival: 0, burst: 2 },
  { id: 'P5', kind: 'extra', name: '又一個', arrival: 0, burst: 2 }
];

function cpuStory() {
  const everyone = CPU_JOBS.map(job => job.id);
  const first = planOf(simulateSchedule(CPU_JOBS, { algo: 'FCFS' }));
  const short = planOf(simulateSchedule(CPU_JOBS, { algo: 'SJF' }));
  const alone = planOf(simulateSchedule([CPU_JOBS[1]], { algo: 'FCFS' }));
  const callName = id => CPU_JOBS.find(job => job.id === id).name;
  const mean = plan => trim(plan.result.avgWaiting);
  const sum = plan => plan.result.rows.reduce((total, row) => total + row.waiting, 0);
  const waits = plan => ['平均等' + mean(plan) + '秒'];
  const nextStation = { text: '第2站：為什麼少算了一次？', act: () => openStation('sync') };
  const GOAL = 10;
  const tries = [];
  let guess = null;
  let begun;
  let turnSize = 2;
  let turnPlan = planOf(simulateSchedule(CPU_JOBS, { algo: 'RR', quantum: 2 }));

  let order = everyone.slice();
  const plans = {};
  const mine = () => plans[order.join()] || (plans[order.join()] = planOf(simulateManual(CPU_JOBS, order)));
  const best = () => mine().result.avgWaiting === short.result.avgWaiting;
  const improved = () => (best() ? mine() : short);

  function because() {
    const place = order.indexOf('P1');
    const [front, back] = [order.slice(0, place), order.slice(place + 1)].map(ids => ids.map(callName));
    const change = id => { const [old, now] = [first, mine()].map(plan => plan.row(id).waiting); return (now === old ? '還是等' + now + '秒' : '從' + old + '秒變成' + now + '秒，' + (now > old ? '多' : '少') + '等了' + Math.abs(now - old) + '秒'); };
    if (place === 2) return '你把影片放到最後，圖片和解壓縮就不用等24秒。';
    if (place === 1) return front[0] + '移到影片前面，它不用等了。可是' + back[0] + '還在影片後面，' + change(order[2]) + '。';
    return order.join() === everyone.join() ? '順序沒有變，兩個都還是要等影片24秒。' : '影片還在最前面。' + callName('P2') + change('P2') + '；' + callName('P3') + change('P3') + '，加起來一樣。';
  }
  const CONVOY = '短的跟在大的後面一起等，叫護衛效應（Convoy\u00a0Effect）。';
  const mineTag = () => ({ name: order.join() === everyone.join() ? '你排的，跟原本一樣' : '你排的順序', facts: waits(mine()) });

  function clear() { Object.assign(table.state, { set: 'cpu', mat: 1, sink: 0, rows: [], spread: 0, plan: null, time: 0, hand: null }); }
  function setTable(jobs, ids) {
    Object.assign(table.state, { set: 'cpu', mat: 1, sink: 0, rows: [], spread: 0, hand: null });
    table.set('chip', 1, .1);
    table.set('ruler', 1, .5);
    table.set('aside', 0, .8);
    table.set('photoGone', 1, .8);
    table.jobs(jobs, ids);
  }
  function lineUp(rows, tags) {
    const state = table.state;
    const kept = state.rows.length === rows.length && rows.every((plan, i) => plan === state.rows[i]);
    Object.assign(state, { set: 'cpu', mat: 1, sink: 0, hand: null });
    for (const name of ['chip', 'ruler', 'photoGone']) table.set(name, 1, .1);
    table.jobs(CPU_JOBS);
    state.rows = rows;
    if (!kept) state.spread = 0;
    rowTags(tags);
    table.set('aside', 1, .9);
    table.set('spread', 1, 1.1, { delay: kept ? 0 : .15 });
  }
  function compare() {
    const rows = best() ? [first, mine()] : [first, mine(), short];
    const tags = [{ name: '先來先做', facts: waits(first) }, mineTag()];
    if (!best()) tags.push({ name: '短的先做', facts: waits(short) });
    lineUp(rows, tags);
    return rows.length;
  }

  const WAITS = { P1: 'waitA', P2: 'wait', P3: 'waitC' };
  const screen = {
    name: '先選一個', camera: 'screen', travel: 1.7, pick: ['board', 'cpu', 'ram', 'ssd'],
    enter() {
      const reset = () => { clear(); Object.assign(table.state, { mat: 0, chip: 0, aside: 0, ruler: 0, photo: 0, photoGone: 0, done: 0 }); };
      if (table.state.mat > 0) table.away(reset); else reset();
      this.frame = { kind: 'frame', grown: 0, points: () => [['winA', 'winB', 'winC', 'winD'].map(name => app.scene.anchor(name))] };
      guide.dims = [this.frame];
      if (guide.jump && begun !== undefined) { this.clock(24); this.frame.grown = 1; this.why(); return; }
      begun = undefined;
      this.ask();
    },
    walk() { ($('#acts .main') || all('#acts .choice')[1]).click(); },
    clock(time) { app.clock = time; guide.watch = time; showScreen(time, true); },
    ask() {
      guide.replay = null;
      guide.watch = 0;
      this.frame.grown = 0;
      label([]);
      showPick(null, 0);
      tell('三件事同時排進來，你會先做哪一件？', '這一題先規定，做完一件才換下一件。');
      free(...CPU_JOBS.map(job => ({ choice: true, text: job.name + job.burst + '秒', act: () => this.go(job.id) })), { quiet: true, text: '直接看電腦怎麼排', act: () => { begun = null; this.compare(); } });
    },
    go(id) {
      begun = id;
      if (id === 'P1') { this.compare(); return; }
      const job = CPU_JOBS.find(item => item.id === id);
      let spent = 0;
      hold();
      guide.watch = 0;
      this.frame.grown = 0;
      watch('先做' + job.name + '，另外兩個在做什麼？');
      label(CPU_JOBS.filter(item => item.id !== id).map(item => ({ at: WAITS[item.id], text: () => '等了' + Math.floor(spent) + '秒', look: 'flat', scene: true, when: () => spent >= 1 })));
      showPick(id, 0);
      glide(0, job.burst, 2.4, time => { spent = time; showPick(id, time); }, { delay: .9, curve: steady, done: () => {
        playSound('drop');
        later(calm() ? 0 : .7, () => {
          guide.replay = () => this.go(id);
          tell(job.name + job.burst + '秒就完成了', '這' + job.burst + '秒裡，另外兩個都在等。');
          free({ text: '看電腦原本怎麼排', act: () => this.compare() });
        });
      } });
    },
    compare() {
      hold();
      label([]);
      showPick(null, 0);
      guide.watch = 0;
      this.frame.grown = 0;
      watch(begun === 'P1' ? '先做影片，看中間那張圖片要等多久' : '回到一開始，這次照電腦的順序');
      if (calm()) { this.clock(24); this.frame.grown = 1; this.why(); return; }
      glide(0, 1, .4, value => { this.frame.grown = value; }, { delay: 1.2 });
      glide(0, 24, 3.6, time => this.clock(time), { delay: 1.6, curve: steady, done: () => later(1, () => this.why()) });
    },
    why() {
      guide.replay = () => this.compare();
      tell('處理只要3秒的圖片，為什麼等了24秒？', begun === 'P1' ? '影片先做24秒，這段時間另外兩個都得等。你和電腦原本排的一樣。' : '三個同時排進來，這次電腦照清單順序，先做影片。');
      free(next(app.done.intro ? '把CPU拿到桌上看' : '去問CPU'));
    }
  };

  const chip = {
    name: 'CPU', camera: 'cpu', travel: 2.4, pick: ['cpu'], same: true,
    skip: () => Boolean(app.done.intro),
    enter() {
      clear();
      Object.assign(table.state, { mat: 0, chip: 0, aside: 0, ruler: 0, photo: 0, photoGone: 0, done: 0 });
      tell('這是CPU，負責執行程式的指令');
      free(next('拿到桌上看'));
    }
  };

  const photo = {
    name: '一張圖片', camera: 'near', travel: 2.3,
    enter() {
      const fresh = table.state.chip < 1;
      clear();
      Object.assign(table.state, { aside: 0, ruler: 0, photoGone: 0, done: 0 });
      table.jobs(CPU_JOBS, ['P2', 'P1', 'P3'], []);
      const explain = () => tell('先處理一張圖片就好，CPU要忙3秒', '點圖片，把這3秒拆成方塊。這裡的CPU只有一個核心，一次只做一個工作。拿出來只是示範，開著的電腦不能拔CPU。');
      if (!fresh || guide.jump) { table.state.photo = 1; table.set('chip', 1, .1); explain(); free(next('把3秒變成方塊')); return; }
      table.state.photo = 0;
      table.set('chip', 1, 2.1);
      hold();
      watch('把CPU放到桌上講');
      table.set('photo', 1, .5, { delay: 2.15, done: () => { playSound('drop'); later(.3, () => { explain(); free(next('把3秒變成方塊')); }); } });
    },
    touch(id) { if (id === 'photo' && !guide.busy) $('#acts .main').click(); },
    hover: id => id === 'photo' && !guide.busy
  };

  const unit = {
    name: '一顆1秒', camera: 'near',
    enter() {
      clear();
      Object.assign(table.state, { chip: 1, aside: 0, photo: 1, photoGone: 0, done: 0 });
      table.jobs(CPU_JOBS, ['P2', 'P1', 'P3'], ['P2']);
      const pile = table.stage.pileOf('P2');
      pile.born = 0;
      table.state.ruler = guide.jump ? 1 : 0;
      if (guide.jump && this.over) { pile.born = 1; table.state.hand = { id: 'P2', done: 3, t: 0 }; table.state.done = 3; this.finish(); return; }
      hold();
      watch('看圖片變成幾顆方塊');
      glide(0, 1, 1.4, value => { pile.born = value; }, { curve: steady });
      table.set('ruler', 1, .7, { delay: 1.1, done: () => { table.state.hand = { id: 'P2', done: 0, t: 0 }; tell('一顆方塊，就是CPU忙1秒', '處理這張圖片要3秒，所以是3顆。拿第一顆放到CPU上，後面會接著做。做完一顆，圖片會好多少？'); free({ text: '開始做', act: () => this.work() }); } });
    },
    work(from = 0) {
      const hand = table.state.hand;
      hold();
      watch('做完一顆，圖片會好多少？');
      hand.t = from;
      glide(from, 1, 1.35 * (1 - from), value => { hand.t = value; table.state.done = hand.done + clamp((value - .3) / .36, 0, 1); }, { curve: steady, done: () => {
        hand.done++;
        hand.t = 0;
        playSound('drop');
        if (hand.done < 3) {
          later(calm() ? 0 : .8, () => this.work());
        } else {
          this.finish();
        }
      } });
    },
    finish() {
      this.over = true;
      guide.replay = () => { table.state.hand.done = 0; table.state.done = 0; this.work(); };
      tell('3顆做完，剛好3秒，圖片處理好了', '尺上1格就是1秒。所以這張圖片本來就只要3秒。');
      free(next('那它為什麼等了24秒？'));
    }
  };

  const crowd = {
    name: '前面有人', camera: 'table', travel: 1.5,
    enter() {
      const fresh = table.state.hand !== null && !guide.jump;
      clear();
      Object.assign(table.state, { chip: 1, aside: 0, ruler: 1, photo: 1 });
      const explain = () => tell('因為前面還有一支影片，要24秒', '就像你只買一瓶水，前面的人推了一整車。');
      guide.stress = 'P2';
      if (!fresh) { explain(); table.state.photoGone = 1; table.jobs(CPU_JOBS); free(next('那最後面的解壓縮呢？')); return; }
      table.jobs(CPU_JOBS, ['P2', 'P1', 'P3'], ['P2']);
      Object.assign(table.state, { plan: alone, time: alone.total + 2 });
      guide.status = job => job.burst + '秒';
      hold();
      watch('看圖片的前面還有誰');
      table.back(() => { table.state.plan = null; });
      table.set('photoGone', 1, 1, { delay: .2 });
      later(1.1, () => table.stage.setOrder(everyone));
      table.drop('P1', 1.5);
      table.drop('P3', 2.1);
      later(3.6, () => { explain(); free(next('那最後面的解壓縮呢？')); });
    }
  };

  const wager = {
    name: '猜猜看', camera: 'table',
    enter() {
      setTable(CPU_JOBS);
      const start = () => {
        table.state.plan = null;
        guide.unset = guess === null;
        guide.flag = guess === null ? 12 : guess;
        guide.stress = 'P3';
        tell('猜猜看，解壓縮第幾秒才開始？', '三個工作同時到，照順序一個一個做。換人不花時間，也不用等讀檔。拖牌子或點尺來猜。');
        if (guess === null) free({ quiet: true, text: '直接看結果', act: next('').act }); else free(next('猜好了，開始做'));
      };
      table.back(start);
    },
    guessed(second) {
      guess = second;
      if (!guide.unset) return;
      guide.unset = false;
      free(next('猜好了，開始做'));
    }
  };

  const queue = {
    name: '先來先做', camera: 'table',
    enter() {
      setTable(CPU_JOBS);
      table.state.plan = null;
      guide.flag = guess;
      this.play = () => { guide.mark = null; guide.stress = null; guide.flag = guess; lead('解壓縮第幾秒才輪到？', () => table.play(first, [[2, 1.7], [21.5, 6.5], [27.5, 2.6], [30, 4]], () => {
        const begin = first.start('P3');
        const off = Math.abs(begin - guess);
        guide.mark = { at: begin, text: '第' + begin + '秒開始' };
        guide.stress = 'P3';
        const late = '第' + begin + '秒才輪到解壓縮';
        if (off === 0) guide.flag = null;
        tell(guess === null ? late : off === 0 ? '猜對了，' + late : late + '，你猜的差了' + off + '秒', '影片24秒加圖片3秒，它都要等。照排隊的順序一個一個做，叫做「先來先做」。');
        guide.replay = () => { rewinding('解壓縮第幾秒才輪到？'); table.back(() => { table.state.plan = null; this.play(); }); };
        free(next('大家平均等了多久？'));
      })); };
      this.play();
    }
  };

  const average = {
    name: '平均', camera: 'table',
    enter() {
      setTable(CPU_JOBS);
      table.set('aside', 1, .9);
      Object.assign(table.state, { plan: first, time: first.total + 2 });
      guide.bare = true;
      const last = CPU_JOBS.length - 1;
      const because = { P1: '影片第一個做，所以不用等', P2: '圖片等的24秒，CPU都在做影片', P3: '解壓縮等的27秒，是影片24秒加圖片3秒' };
      this.bars = CPU_JOBS.map((job, i) => {
        const wait = first.row(job.id).waiting;
        const bar = { kind: 'wait', id: job.id, job: job.kind, wait: wait, value: wait, grown: 0 };
        bar.line = () => ['dim0,' + (last - i), 'dim' + bar.value + ',' + (last - i)];
        bar.text = () => (bar.value === wait ? job.name + (wait ? '等' + wait + '秒' : '不用等') : Math.round(bar.value) + '秒');
        bar.enter = () => { guide.trace = job.id; if (!guide.busy && $('#note').textContent !== because[job.id]) $('#note').textContent = because[job.id]; app.scene.wake(); };
        bar.leave = () => { guide.trace = null; app.scene.wake(); };
        bar.act = bar.enter;
        glide(0, 1, .55, value => { bar.grown = value; }, { delay: .4 + i * .4 });
        return bar;
      });
      const wide = table.stage.layout.span === 30;
      const level = first.result.avgWaiting;
      this.line = { kind: 'mean', line: ['dim' + level + ',' + (last + .95), wide ? 'foot' + level : 'dim' + level + ',-.6'], text: '平均' + mean(first) + '秒', grown: 0 };
      const traced = { kind: 'area', points: () => (guide.trace ? table.stage.frames(0, first.row(guide.trace).waiting).map(shape => shape.map(app.scene.project)) : []) };
      guide.dims = [...this.bars, this.line, traced];
      if (guide.jump) { this.line.grown = 1; this.settle(); return; }
      hold();
      watch('看每個工作等了多久');
      later(1.9, () => { tell('一條線，就是一個工作等的時間', '指著一條線，看它在等哪幾顆方塊。三條線攤平，會剩多長？'); free({ text: '把三條線平均', act: () => this.level() }); });
    },
    level() {
      const level = first.result.avgWaiting;
      guide.trace = null;
      hold();
      watch('三條線攤平，會剩多長？');
      for (const bar of this.bars) glide(bar.wait, level, 1.1, value => { bar.value = value; }, { done: () => glide(level, bar.wait, .9, value => { bar.value = value; }, { delay: 1.6 }) });
      glide(0, 1, .5, value => { this.line.grown = value; }, { delay: 1.1 });
      later(3.7, () => this.settle());
    },
    settle() {
      guide.replay = () => this.level();
      tell('三個工作平均等了' + mean(first) + '秒', '（0＋24＋27）÷3＝' + mean(first) + '。沒有人真的等17秒，這是拿來比較排法用的。');
      free(next('換個順序會比較好嗎？'));
    }
  };

  const sort = {
    name: '換你排', camera: 'table',
    enter() {
      const plan = table.state.plan;
      setTable(CPU_JOBS, order);
      if (!plan) table.state.time = 0;
      rewinding();
      table.back(() => {
        table.state.plan = null;
        guide.sortable = true;
        const early = begun === 'P2' || begun === 'P3' ? '一開始你先做' + callName(begun) + '，這次三個都由你排。' : '';
        tell('換你排，把平均17秒降到' + GOAL + '秒以內', early + '拖著方塊走，或點一下往前移' + (early ? '，可以一直試。' : '。按下去才知道結果，可以一直試。'));
        everyone.forEach((id, i) => { later(.25 + i * .16, () => { table.state.lift = id; }); later(.41 + i * .16, () => { if (table.state.lift === id) table.state.lift = null; }); });
        free(next('照這個順序做'));
      });
    },
    sorted(ids) { order = ids.slice(); }
  };

  const played = {
    name: '比比看', camera: 'table',
    enter() {
      setTable(CPU_JOBS, order);
      table.state.plan = null;
      const play = done => lead('照你的順序做，誰等得比較少？', () => table.play(mine(), [[1.5, 3], [30, 6.5]], () => later(.5, done)));
      play(() => {
        if (!guide.jump) tries.push(mean(mine()));
        this.judge();
      });
      this.again = () => { rewinding('照你的順序做，誰等得比較少？'); clear(); setTable(CPU_JOBS, order); play(() => this.judge()); };
    },
    judge() {
      guide.replay = this.again;
      const now = mine().result.avgWaiting;
      const before = tries.slice(0, -1);
      const history = before.length && !best() ? '之前試過' + [...new Set(before)].join('、') + '秒。' : '';
      lineUp([first, mine()], [{ name: '先來先做', facts: waits(first) }, mineTag()]);
      if (best()) {
        tell('平均從' + mean(first) + '秒變成' + mean(mine()) + '秒，這一題最少了', because() + CONVOY);
        free(next('那全部做完會提早嗎？'));
        return;
      }
      tell(now <= GOAL ? '平均剛好' + mean(mine()) + '秒，做到了，還能再少' : '平均還是' + mean(mine()) + '秒', because() + history);
      free(Object.assign(next('看看更好的排法'), { quiet: true }), { text: '再試一次', act: () => toStep(guide.index - 1) });
    }
  };

  const better = {
    name: '更好的排法', camera: 'rows', travel: 1.3, same: true,
    skip: best,
    enter() {
      compare();
      tell('短的先做，平均只要等' + mean(short) + '秒', '原本是' + mean(first) + '秒，你排的是' + mean(mine()) + '秒。影片放最後，就沒有人要陪它等24秒。' + CONVOY);
      free(next('那全部做完會提早嗎？'));
    }
  };

  const finish = {
    name: '會提早做完嗎', get camera() { return best() ? 'table' : 'rows'; }, travel: 1.2,
    enter() {
      const rows = compare();
      this.line = { kind: 'same', line: ['cap' + first.total, 'end' + (rows - 1) + ',' + first.total], text: '都是第' + first.total + '秒做完', grown: 0 };
      if (guide.jump) { this.answer(this.picked); return; }
      this.picked = undefined;
      tell((best() ? '你把平均從' : '短的先做，平均從') + mean(first) + '秒降到' + mean(short) + '秒，那全部做完會提早嗎？', '先猜一下。');
      free({ choice: true, text: '會提早', act: () => this.answer(false) }, { choice: true, text: '一樣第30秒', act: () => this.answer(true) }, { choice: true, text: '反而更晚', act: () => this.answer(false) }, { quiet: true, text: '直接看答案', act: () => this.answer() });
    },
    answer(right) {
      this.picked = right;
      guide.dims = [this.line];
      glide(0, 1, .7, value => { this.line.grown = value; });
      tell(right === false ? '沒有，還是第30秒做完' : right ? '對，一樣是第30秒' : '一樣是第30秒做完', '每把尺都是30顆方塊，中間也沒有空下來。要是得等新工作來，或換工作要花時間，就不一定了。');
      free(next('那誰反而等更久？'));
    }
  };

  const loser = {
    name: '誰等更久', get camera() { return best() ? 'table' : 'rows'; },
    enter() {
      const rows = compare();
      const after = improved();
      this.asked = null;
      const area = { kind: 'area', points: () => (guide.trace ? [[first, 0], [after, rows - 1]].flatMap(([plan, row]) => table.stage.frames(plan.start(guide.trace), plan.row(guide.trace).finish, row, rows)).map(shape => shape.map(app.scene.project)) : []) };
      guide.dims = [area];
      this.after = after;
      if (guide.jump) { this.show('P1'); return; }
      tell('平均變少了，有沒有誰反而等更久？', '點桌上的方塊或下面的名字，看它前後各等了多久。');
      this.ask();
    },
    ask() {
      this.found = false;
      free(...CPU_JOBS.map(job => ({ choice: true, text: job.name, act: () => this.show(job.id) })), { quiet: true, text: '直接看答案', act: () => this.show('P1') });
    },
    touch(id) { if (!guide.busy && !this.found) this.show(id); },
    hover(id) {
      if (this.found) return false;
      if (guide.trace !== id && (id || !this.asked)) { guide.trace = id; app.scene.wake(); }
      return Boolean(id);
    },
    show(id) {
      const [old, now] = [first, this.after].map(plan => plan.row(id).waiting);
      const words = wait => (wait ? '等' + wait + '秒' : '不用等');
      guide.trace = id;
      this.asked = id;
      app.scene.wake();
      if (now > old) {
        this.found = true;
        tell(callName(id) + '原本' + words(old) + '，現在要' + words(now), '平均變好，不代表每個工作都變好。排的時候還要想，這樣對它公不公平。');
        free(next('這件事叫什麼？'));
        return;
      }
      tell(callName(id) + '從' + words(old) + '變成' + words(now), '它是少等的那個，再看看別的。');
      this.ask();
    }
  };

  const title = {
    name: 'CPU排程', get camera() { return best() ? 'table' : 'rows'; },
    enter() {
      const tags = [{ name: '先來先做', term: 'FCFS', facts: waits(first) }, best() ? { name: '短的先做', term: 'SJF，就是你排的', facts: waits(mine()) } : mineTag()];
      if (!best()) tags.push({ name: '短的先做', term: 'SJF', facts: waits(short) });
      lineUp(best() ? [first, mine()] : [first, mine(), short], tags);
      app.done.cpu = true;
      tell('決定下一個換誰做，就叫CPU排程（CPU\u00a0Scheduling）', '這裡把每件工作當成一個行程（Process，也叫程序），就是程式的一次執行，排隊中的也算。「短的先做」得先知道要多久，通常靠估計。');
      free({ quiet: true, text: '自己改題目玩', act: () => takeToLab({ algo: 'FCFS', other: 'SJF' }) }, { choice: true, text: '延伸：短的一直來呢？', act: next('').act }, nextStation);
    }
  };

  const unfair = {
    name: '可能一直輪不到', camera: 'table', extra: true,
    enter() {
      const lines = [['P2', 'P3', 'P1', 'P4', 'P5'], ['P2', 'P3', 'P4', 'P1', 'P5'], ['P2', 'P3', 'P4', 'P5', 'P1']];
      clear();
      setTable(CROWD, guide.jump ? lines[2] : lines[0]);
      guide.status = job => (job.id === 'P1' ? '還在等' : job.burst + '秒');
      guide.stress = 'P1';
      const explain = () => { guide.replay = () => this.enter(); tell('要是短的一直來，影片可能一直等不到', '圖片和解壓縮後面，又插進兩個新工作當例子。一直排隊卻輪不到，叫做飢餓（Starvation）。'); };
      if (guide.jump) { explain(); free(next('不能大家輪流嗎？')); return; }
      hold();
      watch('短的一直來，影片會被擠到哪裡？');
      ['P4', 'P5'].forEach((id, i) => {
        table.stage.pileOf(id).drop = 0;
        later(.9 + i * 1.5, () => table.stage.setOrder(lines[i + 1]));
        table.drop(id, 1.2 + i * 1.5);
      });
      later(3.8, () => { explain(); free(next('不能大家輪流嗎？')); });
    }
  };

  const turns = {
    name: '輪流做', camera: 'table', extra: true,
    enter() {
      clear();
      setTable(CPU_JOBS);
      this.ask();
    },
    ask() {
      guide.replay = null;
      guide.mark = null;
      guide.stress = null;
      tell('可以，每個工作做一下就換下一個', '一次做幾秒？這個秒數叫時間量（Time\u00a0Quantum）。看圖片會提早多少。');
      free(...[1, 2, 4].map(size => ({ choice: true, text: size + '秒', act: () => this.go(size) })));
    },
    go(size) {
      turnSize = size;
      turnPlan = planOf(simulateSchedule(CPU_JOBS, { algo: 'RR', quantum: size }));
      guide.mark = null;
      guide.stress = null;
      hold();
      watch('圖片第幾秒就能開始？');
      table.back(() => table.play(turnPlan, [[turnPlan.row('P3').finish, 2.4], [30, 6.5]], () => {
        const begin = turnPlan.start('P2');
        guide.stress = 'P2';
        guide.replay = () => this.go(size);
        guide.mark = { at: begin, text: '圖片第' + begin + '秒就開始' };
        tell('圖片不用等24秒，第' + begin + '秒就開始動', '大家都有進度，叫並行（Concurrency），一個核心也行。好幾個核心真的同時做，叫平行（Parallelism）。');
        free({ quiet: true, text: '換一個秒數', act: () => this.ask() }, next('三種排法放一起看'));
      }));
    }
  };

  const all3 = {
    name: '三種排法', camera: 'rows', travel: 1.4, extra: true,
    enter() {
      const facts = plan => [waits(plan)[0], '圖片第' + plan.start('P2') + '秒開始'];
      lineUp([first, short, turnPlan], [
        { name: '先來先做', term: 'FCFS', facts: facts(first) },
        { name: '短的先做', term: 'SJF', facts: facts(short) },
        { name: '輪流做，一次' + turnSize + '秒', term: 'RR', facts: facts(turnPlan) }
      ]);
      tell('工作一樣多，換個排法，等的人就不一樣', '帶這三個工作去自由實驗，可以改秒數，也可以加新的工作。');
      free({ quiet: true, text: '自己改題目玩', act: () => takeToLab({ algo: 'RR', quantum: turnSize, other: 'SJF' }) }, nextStation);
    }
  };

  return [screen, chip, photo, unit, crowd, wager, queue, average, sort, played, better, finish, loser, title, unfair, turns, all3];
}
