/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
function pageStory() {
  const SHORT = [1, 2, 1, 3, 4, 1];
  const TURNED = [1, 2, 1, 3, 4, 2];
  const LONG = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5];
  const RULES = { FIFO: '搬走最早進來的', LRU: '搬走最久沒用的', OPT: '先看到後面再選' };
  const least = simulatePaging(LONG, 3, 'OPT').faults;
  const desk = () => table.stage.pages.state;
  const nth = page => '第' + page + '份';
  let picks = [];
  let planned = [];
  let mine = null;
  let tries = [];

  function lay(list, steps, at, more) {
    table.bring('page');
    Object.assign(desk(), { list: list, steps: steps, at: at, count: 3, kinds: Math.max(...list, 4), open: list.length, look: -1, want: [0, 0, 0, 0], pace: pace, shown: 1, whole: 0, ink: 0, kept: 0, leave: 0, how: 'drop' }, more);
    slide('duel', 0, .5);
    if (guide.jump) desk().duel = 0;
  }
  const pace = at => { const step = desk().steps[Math.floor(at)]; return step && step.hit ? 1.7 : .95; };
  function slide(name, to, seconds, done, delay) {
    const state = desk();
    if (state[name] === to) { if (done) done(); return; }
    glide(state[name], to, seconds, value => { state[name] = value; }, { done: done, delay: delay });
  }
  const taken = () => { const state = desk(), done = Math.floor(state.at + 1e-6); return done ? state.steps[done - 1].faults : 0; };
  const count = () => (narrow() || short() ? '' : '去SSD') + '拿了' + taken() + '次';
  const names = (extra, news) => label([
    { at: '@ssd', text: 'SSD：全部都有', cue: () => guide.step.hint && guide.step.hint.ssd && { text: guide.step.hint.ssd, hot: true }, when: () => desk().duel < .05 && desk().whole < .05 && !(news && news.when()) },
    ...(news ? [Object.assign({ at: '@ssd', look: 'hot' }, news)] : []),
    { at: '@memory', text: () => '記憶體：' + desk().count + '格', cue: () => guide.step.hint && guide.step.hint.memory && { text: guide.step.hint.memory, hot: true }, when: () => desk().duel < .05 },
    { at: () => (short() ? '@before' : '@req0'), text: count, look: 'left count', cue: () => guide.step.hint && guide.step.hint.count && { text: count(), hot: true }, when: () => desk().duel < .05 && desk().at >= 1 },
    ...(extra || [])
  ]);
  const wait = (seconds, act) => later(calm() ? 0 : seconds, act);

  const split = {
    name: '放不下', camera: 'page', travel: 1.8,
    enter() {
      lay(SHORT, [], 0, { open: 0, shown: 0, whole: guide.jump || calm() ? 0 : 1 });
      names([]);
      const ready = () => {
        tell('照片太大，被拆成4份，都放在SSD', '看到哪裡，就要把那一份搬進記憶體，可是只剩3格。切成四塊只是方便看，真的電腦是照固定大小切。');
        free(next('開始看照片'));
      };
      if (desk().whole === 0) { ready(); return; }
      const play = () => { hold(); watch('這麼大的照片要怎麼放？'); slide('whole', 0, 2.2, () => { guide.replay = () => { desk().whole = 1; app.scene.wake(); play(); }; ready(); }, 2.4); };
      play();

    }
  };

  const fetch = {
    name: '用到才拿', camera: 'page',
    enter() {
      const run = simulatePaging(SHORT, 3, 'FIFO').steps;
      names();
      if (guide.jump) { lay(SHORT, run, 4, { open: 4 }); this.full(); return; }
      lay(SHORT, run, 0, { open: 1, look: 0, shown: desk().shown });
      slide('shown', 1, .5);
      tell('先看第1份，記憶體裡還沒有', '下面這排是要看的順序，後面的先蓋著。點SSD裡的第1份，把它拿過來。後面哪一次不用再去SSD？');
      free({ text: '去SSD拿第1份', act: () => this.take() });
    },
    touch(id) { if (id === 'home1' && !guide.busy && desk().at < 1) this.take(); },
    hover(id) { return id === 'home1' && !guide.busy && desk().at < 1; },
    take() {
      desk().look = -1;
      const hint = parts => { this.hint = parts; app.scene.wake(); };
      const go = (to, before, after, rest) => next => { hint(before); rollTo(to, () => { hint(after); wait(rest, next); }); };
      const plays = [go(1, { ssd: '拿第1份' }, { count: true }, 1.1), go(2, { ssd: '拿第2份' }, { count: true }, 1), go(3, { memory: '又要第1份' }, { memory: '已經在，不用拿' }, 1.6), go(4, { ssd: '拿第3份' }, { count: true }, 1)];
      const play = i => { if (i < plays.length) plays[i](() => play(i + 1)); else { hint(null); this.full(); } };
      lead('哪一次不用再去SSD？', () => play(0));
    },
    full() {
      guide.replay = () => { this.hint = null; rewinding('哪一次不用再去SSD？'); rollTo(0, () => { desk().open = 1; this.take(); }); };
      tell('拿了3次，記憶體的3格都滿了', '第二次看第1份時它還在，就不用再拿。去SSD拿很慢，越少次越好。下一個要看第4份。');
      free(next('那第4份要放哪裡？'));
    }
  };

  const choose = {
    name: '搬走誰', camera: 'page', hint: null,
    enter() {
      this.open = false;
      this.hint = null;
      names([{ at: () => '@req' + Math.max(0, desk().look), text: () => '現在要' + nth(SHORT[Math.max(0, desk().look)]), look: 'hot', when: () => desk().look > 3 && !guide.reel }]);
      if (guide.jump && picks.length) { this.finish(this.play()); desk().at = 6; return; }
      this.begin();
    },
    play() { const first = picks[0]; return replayPaging(SHORT, 3, [first, first]); },
    begin() {
      const start = replayPaging(SHORT, 3, []);
      const ready = () => {
        guide.replay = null;
        picks = [];
        this.open = true;
        lay(SHORT, start.steps, 4, { open: 5, look: 4 });
        tell('要看第4份，可是3格都滿了，搬走誰？', '點一份搬走。後面要看什麼現在不知道，剛搬走的還會用到嗎？');
        free(...start.frames.map((page, i) => ({ choice: true, text: nth(page), act: () => this.swap(i) })));
      };
      if (guide.jump || desk().at <= 4 || desk().list !== SHORT) { ready(); return; }
      rewinding();
      this.open = false;
      rollTo(4, ready);
    },
    touch(id) { if (this.open && id && id.startsWith('slot')) this.swap(Number(id.slice(4))); },
    hover(id) { return lift(this.open, id); },
    swap(frame) {
      this.open = false;
      picks = [frame];
      const show = this.play();
      const gone = SHORT[[0, 1, 3][frame]];
      Object.assign(desk(), { steps: show.steps, want: [0, 0, 0, 0], look: -1 });
      hold();
      this.follow(show, gone);
    },
    follow(show, gone) {
      const hint = parts => { this.hint = parts; app.scene.wake(); };
      hold();
      watch('剛搬走的，等一下還會用到嗎？');
      hint({ memory: '搬走' + nth(gone) });
      rollTo(5, () => wait(.5, () => {
        Object.assign(desk(), { open: 6, look: 5 });
        hint({ memory: gone === 1 ? '咦，第1份剛搬走' : '第1份還在' });
        wait(gone === 1 ? 2 : 1.4, () => {
          desk().look = -1;
          hint(gone === 1 ? { ssd: '再拿一次第1份' } : { memory: '第1份還在，不用拿' });
          rollTo(6, () => { hint({ count: true }); wait(1.3, () => {
            this.hint = null;
            guide.replay = () => { rewinding('剛搬走的，等一下還會用到嗎？'); rollTo(4, () => { Object.assign(desk(), { open: 5, look: -1 }); this.follow(show, gone); }); };
            this.finish(show);
          }); });
        });
      }));
    },
    finish(show) {
      const gone = show.steps[4].evicted;
      const again = { text: '再選一次', act: () => this.begin() };
      if (guide.jump) lay(SHORT, show.steps, 6);
      if (gone === 1) {
        tell('多拿了一次，一共' + show.faults + '次', '第1份剛搬走，馬上又搬回來。要是剛剛搬走別的，4次就夠了。');
        free(Object.assign(next('電腦自己怎麼選？'), { quiet: true }), again);
        return;
      }
      tell('還好第1份還在，一共拿了' + show.faults + '次', '你搬走的是' + nth(gone) + '，後面剛好沒用到。如果搬走第1份，就要多拿一次。');
      free(Object.assign(again, { quiet: true }), next('電腦自己怎麼選？'));
    }
  };
  function lift(open, id) {
    const spot = open && id && id.startsWith('slot') ? Number(id.slice(4)) : -1;
    desk().want = [0, 1, 2, 3].map(i => (i === spot ? 1 : 0));
    app.scene.wake();
    return spot >= 0;
  }

  function race(rows, done, mark, look = '從哪一個開始不一樣？') {
    const state = desk();
    guide.dims = [];
    table.bring('page');
    Object.assign(state, { rows: rows.map(row => ({ list: row.list, steps: row.run.steps, at: 0 })), want: [0, 0, 0, 0] });
    const total = rows[0].list.length;
    const fork = rows[0].run.frameCount === rows[1].run.frameCount ? findFirstDifference(rows[0].run, rows[1].run) : -1;
    let paused = false;
    label(rows.map((row, i) => ({ at: '@line' + 'AB'[i], look: 'head start', when: () => state.duel > .9, cue: () => paused && { text: row.name.replace('搬走', '') + '：搬走' + nth(row.run.steps[fork].evicted), hot: true }, text: () => {
      const now = state.rows[i], at = Math.floor(now.at + 1e-6);
      return row.name + '：拿了' + (at ? now.steps[at - 1].faults : 0) + '次';
    } })));
    const split = rows[0].run.steps.findIndex((step, i) => step.hit !== rows[1].run.steps[i].hit);
    const end = () => {
      state.rows.forEach(row => { row.at = total; });
      circle(split < 0 ? [] : mark || [[split, 0, split], [split, 1, split]]);
      done();
    };
    slide('duel', 1, .6);
    if (guide.jump) { state.duel = 1; end(); return; }
    hold();
    watch(look);
    const speed = total > 6 ? 2 : 1.43;
    const run = (from, to, delay, next) => glide(from, to, (to - from) / speed, value => { const last = Math.floor(state.rows[0].at); state.rows.forEach(row => { row.at = value; }); if (Math.floor(value) > last) playSound('tick'); }, { delay: delay, curve: steady, done: next });
    if (fork < 0) { run(0, total, 1, end); return; }
    run(0, fork + 1, 1, () => {
      paused = true;
      circle([[fork, 0, fork], [fork, 1, fork]]);
      wait(2.6, () => { paused = false; circle([]); run(fork + 1, total, 0, end); });
    });
  }
  function circle(spots) {
    guide.dims = spots.length ? [{ kind: 'area', points: () => (desk().duel < .9 ? [] : spots.map(([from, row, to]) => table.stage.pages.outline(from, row, to).map(app.scene.project))) }] : [];
    app.scene.wake();
  }
  const duel = list => ['FIFO', 'LRU'].map(rule => ({ list: list, run: simulatePaging(list, 3, rule), name: RULES[rule] }));

  function contest(options) {
    return {
      name: options.name, camera: 'page',
      enter() {
        if (guide.jump) { race(duel(options.list), () => this.show()); return; }
        options.ask();
        const answer = text => () => { this.guess = text; race(duel(options.list), () => this.show()); };
        this.guess = null;
        free({ choice: true, text: '最早進來的', act: answer('FIFO') }, { choice: true, text: '最久沒用的', act: answer('LRU') }, { choice: true, text: '一樣多', act: answer('same') }, { quiet: true, text: '直接看答案', act: answer(null) });
      },
      show() {
        guide.replay = () => race(duel(options.list), () => this.show());
        const [first, second] = duel(options.list).map(row => row.run.faults);
        const right = first < second ? 'FIFO' : 'LRU';
        options.reveal(!this.guess ? '' : this.guess === right ? '猜對了，' : '跟你猜的不一樣，', first, second);
      }
    };
  }

  const rules = contest({
    name: '兩種規則', list: SHORT,
    ask() {
      lay(SHORT, choose.play && picks.length ? choose.play().steps : simulatePaging(SHORT, 3, 'FIFO').steps, 6);
      names();
      tell('電腦也看不到後面，只能照規則選', '一種搬走最早進來的，一種搬走最久沒用的。剛剛那題，哪一種拿得比較少？');
    },
    reveal(lead, first, second) {
      tell(lead + '最久沒用的只拿' + second + '次，最早進來的拿' + first + '次', '差在框起來的最後一個。第1份最早進來，可是剛剛才又看過，只看誰先進來就把它搬走，馬上又要再拿。');
      free(next('那最久沒用的一定比較好？'));
    }
  });

  const turned = contest({
    name: '只改最後一個', list: TURNED,
    ask() {
      const runs = duel(TURNED);
      Object.assign(desk(), { rows: runs.map(row => ({ list: TURNED, steps: row.run.steps, at: 0 })), duel: 1 });
      label([{ at: '@atA5', text: '1改成2', look: 'hot', when: () => desk().duel > .9 }]);
      tell('只把最後一個從1改成2，這次誰拿得少？', '前面五個都沒變。');
    },
    reveal(lead, first, second) {
      tell(lead + '這次反過來，最早進來的只拿' + first + '次', '最久沒用的把第2份搬走，結果最後剛好要看第2份，拿了' + second + '次。沒有哪個規則每次都贏。');
      free(next('要是先知道後面呢？'));
    }
  });

  const future = {
    name: '先看到後面', camera: 'page',
    enter() {
      this.open = false;
      names([{ at: () => '@req' + Math.max(0, desk().look), text: () => '現在要' + nth(LONG[Math.max(0, desk().look)]), look: 'hot due', when: () => this.open && !(narrow() && desk().look > 5) }]);
      if (guide.jump && mine) { const show = replayPaging(LONG, 3, mine); lay(LONG, show.steps, LONG.length); this.finish(show); return; }
      this.begin();
    },
    begin() {
      guide.replay = null;
      planned = [];
      const show = replayPaging(LONG, 3, planned);
      lay(LONG, show.steps, 0);
      tell('這次順序全部攤開，還多了第5份', '看著後面選要搬走誰，試試看能不能只拿' + least + '次。');
      free({ text: '開始', act: () => this.go() });
    },
    go() {
      const show = replayPaging(LONG, 3, planned);
      Object.assign(desk(), { steps: show.steps, look: -1, want: [0, 0, 0, 0] });
      this.open = false;
      hold();
      watch('看下一個要哪一份');
      rollTo(show.steps.length, () => { if (show.waiting === null) { mine = planned.slice(); tries.push(show.faults); this.finish(show); } else this.ask(show); }, 1.7);
    },
    ask(show) {
      this.open = true;
      desk().look = show.waiting;
      tell('要看' + nth(LONG[show.waiting]) + '，搬走誰？', '已經拿了' + show.faults + '次。看下面還沒用到的那幾個，再決定。');
      free(...show.frames.map((page, i) => ({ choice: true, text: nth(page), act: () => this.swap(i) })));
    },
    touch(id) { if (this.open && id && id.startsWith('slot')) this.swap(Number(id.slice(4))); },
    hover(id) { return lift(this.open, id); },
    swap(frame) { if (!this.open) return; planned.push(frame); this.go(); },
    watch() {
      const best = simulatePaging(LONG, 3, 'OPT');
      hold();
      lay(LONG, best.steps, 0);
      watch('它每次都搬走哪一份？');
      wait(1.2, () => rollTo(LONG.length, () => this.finish(best, true), 1.5));
    },
    finish(show, shown) {
      const again = { text: '再試一次', act: () => this.begin() };
      if (shown) guide.replay = () => this.watch();
      if (show.faults === least) {
        tell((shown ? '這樣選' : '你做到了，') + '只要拿' + least + '次，不可能更少了', '每次搬走最晚才會再用到的，叫最佳置換（OPT）。真的電腦看不到後面，只能拿它來跟別的規則比。');
        free(Object.assign(again, { quiet: true }), next('那多給一格記憶體呢？'));
        return;
      }
      const miss = show.steps.findIndex(step => step.evicted !== null && LONG.indexOf(step.evicted, step.index + 1) > 0 && LONG.indexOf(step.evicted, step.index + 1) - step.index <= 3);
      const early = miss < 0 ? '' : '看第' + (miss + 1) + '個的時候，你搬走' + nth(show.steps[miss].evicted) + '，過沒多久又要用。';
      const best = tries.length > 1 ? '你最好的一次是' + Math.min(...tries) + '次。' : '';
      tell('一共拿了' + show.faults + '次，最少可以' + least + '次', early + best);
      free({ quiet: true, text: '看最少的搬法', act: () => this.watch() }, Object.assign(next('多給一格記憶體呢？'), { quiet: true }), again);
    }
  };

  const TAIL = [[7, 1, 11]];
  const grid = rule => [3, 4].map(count => ({ list: LONG, run: simulatePaging(LONG, count, rule), name: count + '格' }));
  const more = {
    name: '多給一格', camera: 'page',
    enter() {
      if (guide.jump) { race(grid('FIFO'), () => this.settle(), TAIL); return; }
      const [three] = grid('FIFO');
      const state = desk();
      table.bring('page');
      state.rows = grid('FIFO').map((row, i) => ({ list: LONG, steps: row.run.steps, at: i ? 0 : LONG.length }));
      label([{ at: '@lineA', text: '3格：拿了' + three.run.faults + '次', look: 'head start', when: () => state.duel > .9 }, { at: '@lineB', text: '4格：？', look: 'head start', when: () => state.duel > .9 }]);
      slide('duel', 1, .6);
      tell('多給一格記憶體，會少拿幾次嗎？', '同一題，都用「搬走最早進來的」。3格要拿' + three.run.faults + '次，4格呢？先猜。');
      free(...[['less', '比較少'], ['same', '一樣'], ['more', '反而更多']].map(([guess, text]) => ({ choice: true, text: text, act: () => this.go(guess) })), { quiet: true, text: '直接看答案', act: () => this.go(null) });
    },
    go(guess) { this.guess = guess; race(grid('FIFO'), () => this.show(), [], '多一格，真的會少拿嗎？'); },
    result(note) {
      const [three, four] = grid('FIFO').map(row => row.run.faults);
      tell((!this.guess ? '' : this.guess === 'more' ? '猜對了，' : '跟你猜的不一樣，') + '4格反而拿了' + four + '次，比3格的' + three + '次還多', note);
    },
    show() {
      const steps = grid('FIFO')[1].run.steps;
      const [[from, row, to]] = TAIL;
      circle([]);
      watch('後面這五個，是不是剛剛才搬走？');
      const point = k => {
        if (k > to) { this.near = null; this.settle(); return; }
        this.near = k;
        circle([[k - 1, row, k]]);
        playSound('lift');
        wait(k === from ? 2.4 : 1.4, () => point(k + 1));
      };
      if (!guide.labels.some(item => item.chain)) guide.labels.push(...tagged([{ chain: true, at: () => '@atB' + (this.near || from), text: () => '剛搬走' + steps[this.near || from].page + '，又要' + steps[this.near || from].page, look: 'hot under', when: () => Boolean(this.near) }]));
      wait(1.4, () => point(from));
    },
    settle() {
      guide.replay = () => { hold(); this.show(); };
      this.near = null;
      circle(TAIL);
      this.result('多一格，搬走的時間點就變了。框起來的這五個，都是前一步剛搬走，馬上又要用。這叫Bélády異常。');
      free({ quiet: true, text: '換成最久沒用的試試', act: () => this.other() }, next('資料改過了，也能直接丟嗎？'));
    },
    settleAgain() { race(grid('FIFO'), () => this.settle(), TAIL); },
    other() {
      race(grid('LRU'), () => {
        const [three, four] = grid('LRU').map(row => row.run.faults);
        guide.replay = () => this.other();
        tell('換成最久沒用的，3格' + three + '次，4格' + four + '次', '這個規則多給幾格，只會一樣或更少，不會反而變多。');
        free({ quiet: true, text: '再看最早進來的', act: () => this.settleAgain() }, next('資料改過了，也能直接丟嗎？'));
      });
    }
  };

  const edit = {
    name: '畫一筆', camera: 'page',
    enter() {
      lay(SHORT, simulatePaging(SHORT, 3, 'LRU').steps, 6);
      names([{ at: '@low0', text: '改過了', look: 'hot foot', when: () => desk().ink > .95 && desk().leave <= 0 }],
        { text: () => (squat() ? '' : 'SSD的') + (desk().kept > .5 ? '第1份也有了' : '第1份還是舊的'), when: () => desk().ink > .95 && (desk().leave <= 0 || desk().leave >= 1) });
      if (guide.jump && this.how) { Object.assign(desk(), { ink: 1, leave: 1, how: this.how, kept: this.how === 'save' ? 1 : 0 }); this.finish(); return; }
      this.how = null;
      tell('換你在第1份上畫一筆', '點記憶體裡的第1份。SSD那份會跟著變嗎？');
      free({ text: '畫一筆', act: () => this.mark() });
    },
    touch(id) { if (id === 'slot0' && !guide.busy && desk().ink === 0) this.mark(); },
    hover(id) { return lift(!guide.busy && desk().ink === 0 && id === 'slot0', id); },
    mark() {
      desk().want = [0, 0, 0, 0];
      hold();
      watch('SSD那份會跟著變嗎？');
      slide('ink', 1, 1.3, () => wait(1.2, () => this.ask()));
    },
    ask() {
      guide.replay = null;
      desk().leave = 0;
      desk().kept = 0;
      desk().ink = 1;
      app.scene.wake();
      tell('現在要把第1份搬走，可以直接丟掉嗎？', '你改的是記憶體裡的那一份，SSD裡的還沒有變。搬走之後，那一筆還在嗎？');
      free({ choice: true, text: '直接丟掉', act: () => this.take('drop') }, { choice: true, text: '先存回SSD', act: () => this.take('save') });
    },
    take(how) {
      this.how = how;
      desk().how = how;
      hold();
      watch('那一筆還在嗎？');
      slide('leave', 1, 1.3, () => { if (how === 'save') { desk().kept = 1; playSound('drop'); } app.scene.wake(); wait(.5, () => this.finish()); });
    },
    finish() {
      guide.replay = () => { Object.assign(desk(), { leave: 0, kept: 0, ink: 1 }); this.take(this.how); };
      const again = { text: '換另一種試試', act: () => this.ask() };
      if (this.how === 'drop') {
        tell('你畫的那一筆不見了', 'SSD裡還是舊的，下次拿回來也不會有。改過的，搬走之前要先存回去。');
        free(Object.assign(next('這些東西叫什麼？'), { quiet: true }), again);
        return;
      }
      tell('那一筆留下來了', '改過的要先存回去。沒改過的，SSD本來就有一樣的，直接丟就好，還能少跑一趟。');
      free(Object.assign(again, { quiet: true }), next('這些東西叫什麼？'));
    }
  };

  const terms = {
    name: '頁面置換', camera: 'page',
    enter() {
      lay(SHORT, simulatePaging(SHORT, 3, 'LRU').steps, 6);
      app.done.page = true;
      this.show(false);
    },
    show(more) {
      const how = edit.how;
      Object.assign(desk(), more ? { ink: 1, leave: 0, kept: 0 } : { ink: how ? 1 : 0, leave: how ? 1 : 0, how: how || 'drop', kept: how === 'save' ? 1 : 0 });
      app.scene.wake();
      if (more) {
        const word = (full, brief) => () => (short() ? brief : full);
        label([{ at: '@ssd', text: word('一份叫「分頁」Page，大小都一樣', '分頁 Page') }, { at: '@memory', text: word('一格叫「頁框」Frame', '頁框 Frame') }, { at: '@low0', text: '改過的分頁 Dirty Page', look: 'hot foot' }, { at: () => (short() ? '@req5' : '@req0'), text: word('不在記憶體，叫分頁錯誤 Page Fault', '分頁錯誤 Page Fault'), look: 'left past' }]);
        tell('這些東西的正式名稱', '桌上換成剛畫完、還沒存的那一刻。分頁錯誤不是程式寫錯，只是要看的還沒搬進來。');
      } else {
        names();
        tell('滿了要換掉誰，叫頁面置換（Page\u00a0Replacement）', '搬走最早進來的叫FIFO，搬走最久沒用的叫LRU。要是還有空格，就誰都不用搬。');
      }
      free({ quiet: true, text: '從頭再玩', act: () => { picks = []; planned = []; mine = null; tries = []; toStep(0); } }, { quiet: true, icon: 'book', open: more, text: more ? '收起專有名詞' : '對照專有名詞', act: () => { this.show(!more); $('#acts [aria-expanded]').focus({ preventScroll: true }); } }, { choice: true, text: '自己出題玩', act: () => openLab('page') }, { text: '第4站：影片為什麼轉圈圈？', act: () => openStation('stream') });
    }
  };

  return [split, fetch, choose, rules, turned, future, more, edit, terms];
}
