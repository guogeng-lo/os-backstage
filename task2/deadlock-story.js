/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const LOCK_PLANS = [[0, 1], [1, 0]];
const LOCK_SIDE = ['左邊', '右邊'];

function rehearseLocks(rule, picks) {
  const call = id => (id ? 'AB'[id - 1] : null);
  const run = replayLocks({ rule: rule, plans: LOCK_PLANS }, picks);
  const frames = [{ keys: [null, null, null, null], photo: { A: 0, B: 1 } }];
  const ops = [];
  const waits = [];
  const beats = [];
  const did = { A: 0, B: 0 };
  const push = (who, change, cues, count = 1) => {
    const last = frames[frames.length - 1];
    const next = { keys: last.keys.slice(), photo: Object.assign({}, last.photo) };
    change(next);
    ops.push({ who: who, index: did[who], cues: cues });
    did[who] += count;
    frames.push(next);
  };
  for (const { event, state } of run.steps.slice(1)) {
    const who = call(event.thread);
    if (event.result === 'wait') waits.push({ who: who, lock: event.locks[0], beat: beats.length, from: ops.length, to: Infinity });
    if (event.result === 'got') push(who, next => { for (const lock of event.locks) next.keys[lock] = who; }, [[.16, 'key'], [.92, 'drop']]);
    if (event.result === 'back') { push(who, next => { for (const lock of event.freed) next.keys[lock] = null; }, [[.16, 'stop'], [.92, 'drop']]); did[who] = 0; }
    if (event.operation === 'WORK') push(who, next => { next.photo[who] = 1 - next.photo[who]; for (const lock of event.freed) next.keys[lock] = null; }, [[.12, 'lift'], [.6, 'drop'], [.95, 'key']]);
    for (const item of event.given) {
      const lucky = call(item.thread);
      waits.find(wait => wait.who === lucky && wait.to === Infinity).to = ops.length;
      push(lucky, next => { for (const lock of item.locks) next.keys[lock] = lucky; }, [[.16, 'key'], [.92, 'drop']]);
    }
    beats.push({ event: event, who: who, at: ops.length, state: state });
  }
  const state = run.steps[run.steps.length - 1].state;
  return { ops: ops, frames: frames, waits: waits, beats: beats, state: state, done: isLocksDone(state), stuck: isLocksStuck(state) };
}

function followLocks(rule, wish) {
  const rest = wish.slice();
  const order = [];
  let point = createLocks({ rule: rule, plans: LOCK_PLANS });
  while (!isLocksDone(point) && order.length < 20) {
    const index = rest.findIndex(id => canStepLocks(point, id));
    const id = index >= 0 ? rest.splice(index, 1)[0] : point.threads.find(thread => canStepLocks(point, thread.id)).id;
    order.push(id);
    point = stepLocks(point, id).state;
  }
  return order;
}

function lockStory() {
  const IDS = { A: 1, B: 2 };
  const DEMO = [1, 2, 1, 2];
  const other = who => (who === 'A' ? 'B' : 'A');
  const desk = () => table.stage.locks.state;
  let stuck = [];
  let safe = [];

  const isStuck = list => rehearseLocks('own', list).stuck;
  const jam = () => (isStuck(stuck) ? stuck : DEMO);

  function set(show, at, more) {
    table.bring('lock');
    Object.assign(desk(), { ops: show.ops, frames: show.frames, waits: show.waits, at: at, plan: { A: [0, 1], B: [1, 0] }, shown: 1, spare: 0, tug: 0, want: { A: 0, B: 0 } }, more);
    if (guide.jump) for (const who of ['A', 'B']) desk().pull[who] = desk().waits.some(wait => wait.who === who && at >= wait.from && at < wait.to) ? 1 : 0;
  }
  function slide(name, to, seconds, done) {
    const state = desk();
    if (state[name] === to) { if (done) done(); return; }
    glide(state[name], to, seconds, value => { state[name] = value; }, { done: done });
  }
  const brief = () => squat() && (guide.step === causes || Boolean(guide.step.dodges && guide.step.dodges() > 0));
  const album = side => () => (squat() && (guide.busy || guide.step.open) && (heard('A') || heard('B')) ? side + '相簿' : side + '邊的相簿');
  const names = extra => label([
    { at: '@album0', text: album('左') }, { at: '@album1', text: album('右') },
    ...['A', 'B'].map(who => ({ at: '@hand' + who, text: who + '手上', look: who.toLowerCase(), cue: () => heard(who), when: () => !brief() })),
    ...['A', 'B'].map(who => ({ at: '@hand' + who, text: who, look: 'solo ' + who.toLowerCase(), cue: () => heard(who), when: brief })), ...(extra || [])
  ]);

  function heard(who) {
    const { ops, frames, waits, at } = desk();
    const done = Math.min(ops.length, Math.floor(at + .15));
    const stop = waits.find(wait => wait.who === who && at >= wait.from - .01 && at < wait.to + .02);
    const of = short() ? '' : '的';
    if (stop) return { text: who + '在等' + LOCK_SIDE[stop.lock] + of, hot: true };
    if (!done) return null;
    const last = ops.slice(0, done).map(op => op.who).lastIndexOf(who);
    const both = ops[done - 1].who === 'AB';
    if (last < 0 && !both) return null;
    const index = both ? done - 1 : last;
    const has = LOCK_SIDE.filter((_, lock) => frames[index + 1].keys[lock] === who || frames[index + 1].keys[lock + 2] === who);
    const moved = frames[index].photo[who] !== frames[index + 1].photo[who];
    return { text: who + (moved ? (short() || narrow() ? '搬完了' : '搬好了，還鑰匙') : has.length === 2 ? '兩把都有了' : has.length ? '拿到' + has[0] + of : '先放回去'), hot: index === done - 1 };
  }

  const meet = {
    name: '兩把鑰匙', camera: 'pair', travel: 1.8,
    enter() {
      const show = rehearseLocks('own', [1, 1, 1]);
      set(show, guide.jump ? 3 : 0, { shown: 0 });
      names();
      if (guide.jump) { this.done(); return; }
      tell('A和B要把照片搬到對方的相簿', '這次我們替每本相簿各配一把鎖。搬的時候兩本都要鎖著，別人才不會看到少一張。那要拿到幾把鑰匙才能搬？');
      free({ text: '看A搬一次', act: () => lead('拿到幾把才能搬？', () => this.go(0)) });
    },
    go(done) {
      hold();
      const beat = rehearseLocks('own', [1, 1, 1]).beats[done];
      rollTo(beat.at, () => later(calm() ? 0 : .9, () => { if (done === 2) this.done(); else this.go(done + 1); }));
    },
    done() {
      tell('兩把都拿到才能搬，搬完就還', 'B也一樣，只是他要從右邊搬到左邊。');
      guide.replay = () => { rewinding('拿到幾把才能搬？'); rollTo(0, () => this.go(0)); };
      free(next('兩個人一起搬呢？'));
    }
  };

  function player(rule, list, plan) {
    return {
      open: false,
      play: () => rehearseLocks(rule, list()),
      begin() {
        list().length = 0;
        const start = () => { set(this.play(), 0, { plan: plan }); this.ready(); };
        if (guide.jump) { start(); return; }
        rewinding();
        rollTo(0, () => { set(this.play(), 0, { plan: plan, shown: desk().shown }); slide('shown', 1, .5); this.ready(); });
      },
      turns() {
        const { state } = this.play();
        const text = who => {
          const step = nextLockStep(state, IDS[who]);
          if (state.threads[IDS[who] - 1].waiting) return who + '在等' + LOCK_SIDE[step.locks[0]] + '的';
          return step === null ? who + '搬完了' : who + '：' + (step.operation === 'WORK' ? '搬照片' : '拿' + LOCK_SIDE[step.locks[0]]);
        };
        const kept = document.activeElement && document.activeElement.dataset.who;
        free(...['A', 'B'].map(who => ({ choice: true, text: text(who), off: !canStepLocks(state, IDS[who]), act: () => this.touch(who) })));
        all('#acts .choice').forEach((node, i) => { node.dataset.who = 'AB'[i]; node.classList.add('ab'[i]); });
        const again = kept && $('#acts [data-who=' + kept + ']:not([disabled])');
        if (again) again.focus({ preventScroll: true });
      },
      touch(who) {
        if (guide.busy || !this.open || !IDS[who] || !canStepLocks(this.play().state, IDS[who])) return;
        list().push(IDS[who]);
        const show = this.play();
        const beat = show.beats[show.beats.length - 1];
        Object.assign(desk(), { ops: show.ops, frames: show.frames, waits: show.waits });
        desk().want[who] = 0;
        const over = show.done || show.stuck;
        if (over) { this.open = false; hold(); watch(show.stuck ? '看兩個人各在等哪一把' : '看兩張照片在哪裡'); }
        const end = () => { if (over) later(calm() ? 0 : show.stuck ? 2 : 1, () => { this.offerAgain(show); this.finish(show); }); };
        if (beat.event.result === 'wait') { desk().shake[who] = 1; playSound('stop'); app.scene.wake(); end(); } else rollTo(beat.at, end);
        if (!over) this.turns();
      },
      offerAgain(show) {
        guide.replay = () => {
          hold();
          watch('看兩個人各先拿了哪一把');
          const end = () => { desk().waits = show.waits; app.scene.wake(); later(calm() ? 0 : 1.8, () => { this.offerAgain(show); this.finish(show); }); };
          if (show.stuck) desk().waits = [];
          rollTo(0, () => rollTo(show.ops.length, end, .8));
        };
      },
      hover(id) {
        const can = Boolean(this.open && IDS[id] && canStepLocks(this.play().state, IDS[id]));
        for (const who of ['A', 'B']) desk().want[who] = can && who === id ? 1 : 0;
        app.scene.wake();
        return can;
      }
    };
  }
  const railName = { at: '@rail', text: () => (short() ? '一次只做一步' : '一個核心，一次只做一步'), look: 'head rail', when: () => desk().ops.length === 0 && desk().shown > .95 };
  const jammed = () => desk().pull.A > .9 && desk().pull.B > .9;
  const jamSigns = () => [
    { at: '@ring', text: () => (guide.step.dodges ? '讓了' + guide.step.dodges() + '次' : '互相等'), look: 'hot', when: () => (guide.step.dodges ? guide.step.dodges() > 0 : jammed() && (!short() || guide.step === causes)) },
    { at: '@belt', text: '互相等', look: 'hot belt', when: () => short() && !guide.step.dodges && guide.step !== causes && !(guide.step.clock > 0) && jammed() }
  ];

  const breaker = Object.assign(player('own', () => stuck, { A: [0, 1], B: [1, 0] }), {
    name: '讓他們卡住', camera: 'keys',
    enter() {
      this.open = false;
      names([railName]);
      const mine = this.play();
      if (guide.jump && (mine.done || mine.stuck)) { set(mine, mine.ops.length); this.finish(mine); return; }
      this.begin();
    },
    ready() {
      this.open = true;
      tell('換你決定輪到誰，試著讓兩個人都動不了', 'A先拿左邊的，B先拿右邊的。點A或B，他就做下一步。');
      this.turns();
    },
    finish(show) {
      this.open = false;
      const again = { text: '再排一次', act: () => this.begin() };
      if (show.stuck) {
        tell('兩個人都動不了了', 'A拿著左邊的，在等右邊那把。B拿著右邊的，在等左邊那把。誰也沒有要先放手。');
        free(Object.assign(again, { quiet: true }), next('再等一下會好嗎？'));
      } else {
        const first = show.beats.find(beat => beat.event.operation === 'WORK').who;
        tell('這次兩張都搬好了，沒有卡住', first + '先把兩把都拿齊了，' + other(first) + '才拿得到。試試看一人先拿一把。');
        free(Object.assign(next('看一個會卡住的'), { quiet: true }), again);
      }
    }
  });

  const waiting = {
    name: '一直等', camera: 'keys',
    enter() {
      const show = rehearseLocks('own', jam());
      this.clock = guide.jump && this.guess !== undefined ? 1 : 0;
      names([...jamSigns(), { at: () => (short() ? '@belt' : '@rail'), text: () => this.passed(), look: 'head late belt', when: () => this.clock > 0 }]);
      const ready = () => { set(show, show.ops.length, { shown: desk().shown }); slide('shown', 1, .4); if (this.clock) this.done(); else this.ask(); };
      if (guide.jump || jam() === stuck) { ready(); return; }
      hold();
      watch('看一個會卡住的，兩個人各拿走一把');
      rollTo(0, () => { set(show, 0, { waits: [] }); rollTo(show.ops.length, () => { desk().waits = show.waits; app.scene.wake(); later(calm() ? 0 : 1.2, ready); }); });
    },
    passed() { const seconds = Math.round(Math.pow(3600, this.clock)); return '過了' + (seconds < 60 ? seconds + '秒' : seconds < 3600 ? Math.floor(seconds / 60) + '分鐘' : '1小時'); },
    ask() {
      tell('再等久一點，會自己好嗎？', 'A在等B還鑰匙，B也在等A還鑰匙。他們都在等，誰能先動？');
      const pick = guess => () => { this.guess = guess; this.run(); };
      free({ choice: true, text: '會，總有人先放手', act: pick(true) }, { choice: true, text: '不會，會一直卡著', act: pick(false) });
    },
    run() {
      hold();
      watch('他們都在等，誰能先動？');
      glide(0, 1, 4.2, value => { this.clock = Math.max(.001, value); }, { curve: steady, done: () => this.done() });
    },
    done() {
      guide.replay = () => this.run();
      tell((this.guess ? '跟你猜的不一樣，' : '猜對了，') + '等了1小時還是一樣', '沒有人做錯，電腦也沒有當掉。兩個人都在等對方先放手，所以永遠等不到。');
      free(next('要怎麼改才不會卡住？'));
    }
  };

  const METHODS = [
    { rule: 'share', text: '多打一把鑰匙', look: '多一把鑰匙，問題真的解決了嗎？', result: ['不用等了，可是兩個人同時在動同一本', '這就是當初要上鎖的原因，資料又可能少算。所以這件事通常拿不掉。'] },
    { rule: 'all', text: '兩把一次拿齊', look: '拿不齊的人，手上有鑰匙嗎？', result: ['沒有卡住，拿不齊的人空手等', '他手上沒有鑰匙，就不會擋到別人。代價是兩把都空著才輪得到他。'] },
    { rule: 'back', text: '拿不到就先放回去', look: '第二把拿不到，第一把去哪了？', result: ['沒有卡住，可是有人要從頭再拿一次', '他自己先放手，等一下再試，就不會拿著一把等另一把。可是兩邊每次都一起重試，還是可能誰也做不完。'] },
    { rule: 'same', text: '大家都先拿左邊的', look: '先搶同一把，沒搶到的會怎樣？', result: ['沒有卡住，也不用放回去重來', '兩個人一開始就搶同一把，沒搶到的空手等。只要大家都照一樣的順序拿，就圍不成一圈。'] }
  ];
  const CAUSES = [
    Object.assign({}, METHODS[0], { cause: '一把鑰匙同時只能給一個人', name: '互斥', term: 'Mutual Exclusion' }),
    Object.assign({}, METHODS[1], { cause: '手上拿著一把，又在等另一把', name: '占用與等候', term: 'Hold and Wait', more: '他手上沒有鑰匙，就不會擋到別人。剛才「拿不到就先放回去」也是同一個道理。缺點是可能等很久都輪不到。' }),
    { rule: 'keep', look: '可以直接把鑰匙拿走嗎？', cause: '鑰匙在他手上，別人不能硬拿', name: '不可搶先', term: 'No Preemption', result: ['為什麼不能直接把鎖搶過來？', '照片才搬到一半就把鎖交給別人，資料可能會出錯。CPU就可以先記住做到哪裡，換別人執行，之後再接著做，這就是第1站的輪流做。'] },
    Object.assign({}, METHODS[3], { cause: '你等我、我等你，剛好圍成一圈', name: '循環式等候', term: 'Circular Wait' })
  ];
  const shared = {
    ops: [['A', 0], ['B', 1], ['A', 3], ['B', 2], ['AB']].map(([who, key]) => ({ who: who, cues: key === undefined ? [[.12, 'lift'], [.6, 'cover'], [.95, 'key']] : [[.16, 'key'], [.92, 'drop']] })),
    frames: [[null, null, null, null], ['A', null, null, null], ['A', 'B', null, null], ['A', 'B', null, 'A'], ['A', 'B', 'B', 'A'], [null, null, null, null]].map((keys, i) => ({ keys: keys, photo: { A: i > 4 ? 1 : 0, B: i > 4 ? 0 : 1 } })),
    waits: [],
    beats: [1, 2, 3, 4, 5].map(at => ({ at: at }))
  };
  const rehearseMethod = method => (method.rule === 'share' ? shared : rehearseLocks(method.rule, followLocks(method.rule, jam())));

  function perform(method, done) {
    const show = rehearseMethod(method);
    const play = index => {
      const beat = show.beats[index];
      const stop = Boolean(beat.event) && beat.event.result === 'wait';
      desk().waits = show.waits.filter(wait => wait.beat <= index);
      app.scene.wake();
      if (stop) playSound('stop');
      const last = index === show.beats.length - 1;
      const rest = () => later(calm() ? 0 : stop || last ? 1.2 : beat.event && beat.event.result === 'back' ? .9 : .35, () => { if (last) done(); else play(index + 1); });
      if (stop) rest(); else rollTo(beat.at, rest);
    };
    hold();
    watch(method.look);
    rollTo(0, () => {
      set(show, 0, { shown: desk().shown, spare: desk().spare, waits: [] });
      slide('shown', 0, .4);
      slide('spare', method.rule === 'share' ? 1 : 0, .6);
      later(calm() ? 0 : .9, () => play(0));
    });
  }

  const methods = {
    name: '四個辦法', camera: 'pair',
    enter() {
      if (!guide.jump || !this.tried) this.tried = [];
      this.dodges = null;
      names(jamSigns());
      const show = rehearseLocks('own', jam());
      set(show, show.ops.length, { shown: desk().shown });
      slide('shown', 0, .4);
      tell('改一個規定，看會不會好', '選一個辦法，倒回去用一樣的順序再跑一次。');
      this.offer();
    },
    offer() {
      free(...METHODS.map(method => ({ choice: true, text: method.text, off: this.tried.includes(method.rule), act: () => this.test(method) })), this.tried.includes('back') ? { quiet: true, text: '一直互相讓呢？', act: () => this.yield() } : null, this.tried.length ? next('換我試試看') : null);
    },
    yield() {
      const show = rehearseLocks('back', [1, 2, 1, 1, 2, 2, 1, 1, 2, 2]);
      const backs = show.beats.filter(beat => beat.event.result === 'back').map(beat => beat.at);
      rewinding('兩個人一直互相讓，照片搬得完嗎？');
      rollTo(0, () => {
        set(show, 0, { shown: desk().shown, spare: desk().spare, waits: [] });
        slide('spare', 0, .4);
        this.dodges = () => backs.filter(at => desk().at >= at - .1).length;
        const play = index => rollTo(show.beats[index].at, () => later(calm() ? 0 : .22, () => {
          if (index < show.beats.length - 1) { play(index + 1); return; }
          guide.replay = () => { this.dodges = null; this.yield(); };
          tell('一直在動，可是誰都沒搬完', '讓了' + backs.length + '次，還是0張。跟死等不一樣，這叫活鎖（Livelock）。通常讓兩個人各等不一樣久，才不會一直撞在一起。');
          this.offer();
        }), 1.7);
        later(calm() ? 0 : .5, () => play(0));
      });
    },
    test(method) {
      this.dodges = null;
      perform(method, () => {
        if (!this.tried.includes(method.rule)) this.tried.push(method.rule);
        guide.replay = () => this.test(method);
        tell(...method.result);
        this.offer();
      });
    }
  };

  const keeper = Object.assign(player('same', () => safe, { A: [0, 1], B: [0, 1] }), {
    name: '再卡一次看看', camera: 'keys',
    enter() {
      this.open = false;
      names([railName]);
      const mine = this.play();
      if (guide.jump && mine.done) { set(mine, mine.ops.length, { plan: { A: [0, 1], B: [0, 1] } }); this.finish(); return; }
      if (guide.jump) { this.begin(); return; }
      hold();
      slide('spare', 0, .3);
      this.begin();
    },
    ready() {
      this.open = true;
      tell('大家都先拿左邊的，還能讓他們卡住嗎？', '一樣點A或B，怎麼點都可以。');
      this.turns();
    },
    finish() {
      this.open = false;
      const [before, after] = ['own', 'same'].map(rule => exploreLocks({ rule: rule, plans: LOCK_PLANS }));
      tell('怎麼點都不會卡住', '本來有' + before.orders + '種走法，' + before.stuckOrders + '種會卡住。現在有' + after.orders + '種，' + (after.stuckOrders ? after.stuckOrders + '種會卡住。' : '一種都不會。'));
      free({ quiet: true, text: '再試一次', act: () => this.begin() }, next('這種事叫什麼？'));
    }
  });

  const causes = {
    name: '死結', camera: 'pair',
    enter() {
      const show = rehearseLocks('own', jam());
      const ready = () => { set(show, show.ops.length, { shown: 0 }); names(jamSigns()); this.list(); };
      if (guide.jump) { ready(); return; }
      hold();
      watch('再看一次他們怎麼卡住的');
      slide('shown', 0, .4);
      rollTo(0, () => { set(show, 0, { shown: desk().shown, waits: [] }); rollTo(show.ops.length, () => { desk().waits = show.waits; app.scene.wake(); ready(); }); });
    },
    list() {
      tell('互相等，誰都動不了，叫做死結（Deadlock）', '下面四件事全部成立才會發生，少一件就不會。點一件，看可以怎麼做。');
      free(next('除了改規定呢？'));
      showCauses(CAUSES, method => this.replay(method));
    },
    replay(method) {
      $('#causes').hidden = true;
      const title = method.name + '（' + method.term + '）。';
      if (method.rule === 'keep') {
        hold();
        watch(method.look);
        const tug = left => { if (!left) { tell(method.result[0], title + method.result[1]); free({ text: '回到四件事', act: () => this.list() }); return; } desk().tug = 1; playSound('stop'); app.scene.wake(); later(calm() ? 0 : .8, () => tug(left - 1)); };
        later(calm() ? 0 : .7, () => tug(2));
        return;
      }
      perform(method, () => {
        tell(method.result[0], title + (method.more || method.result[1]));
        free({ text: '回到四件事', act: () => { hold(); watch('再看一次他們怎麼卡住的'); rollTo(0, () => { const show = rehearseLocks('own', jam()); set(show, 0, { shown: 0, waits: [], spare: desk().spare }); slide('spare', 0, .3); rollTo(show.ops.length, () => { desk().waits = show.waits; app.scene.wake(); this.list(); }); }); } });
      });
    }
  };

  const ending = {
    name: '預防、避免、偵測', camera: 'pair',
    enter() {
      const show = rehearseLocks('same', followLocks('same', jam()));
      set(show, show.ops.length, { shown: 0 });
      app.done.lock = true;
      names();
      tell('先訂好規定不讓它發生，叫做預防', '給鑰匙之前先算會不會出事，叫避免。發現卡住，再讓一個人放棄、退回起點，叫偵測和復原。也可以乾脆不管，Windows和Linux大多是這樣。');
      free({ quiet: true, text: '從頭再玩', act: () => { stuck = []; safe = []; toStep(0); } }, { choice: true, text: '自己試這幾種', act: () => openLab('lock') }, { text: '第3站：記憶體滿了怎麼辦？', act: () => openStation('page') });
    }
  };

  return [meet, breaker, waiting, methods, keeper, causes, ending];
}

function showCauses(list, pick) {
  const box = $('#causes');
  box.hidden = false;
  box.replaceChildren(...list.map((item, i) => el('button', { onclick: () => pick(item) }, el('i', {}, String(i + 1)), el('b', {}, item.cause), el('small', {}, item.name, el('span', {}, ' ' + item.term)))));
}
