/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
function rehearse(mode, picks) {
  const callName = id => (id === null ? null : 'AB'[id - 1]);
  const frames = [{ shared: 0, owner: 'none', A: null, B: null, key: null, gone: null }];
  const ops = [];
  const waits = [];
  const did = { 1: 0, 2: 0 };
  let state = createSync({ mode: mode });
  let owner = 'none';
  let gone = null;
  const act = id => { const result = stepSync(state, id); state = result.state; return result.event; };
  for (const id of picks) {
    let event = act(id);
    const grab = event.operation === 'LOCK';
    if (grab) {
      if (event.result === 'wait') { waits.push({ who: callName(id), at: ops.length }); continue; }
      event = act(id);
    }
    const op = { who: callName(id), op: event.operation, index: did[id]++, value: event.value, before: event.before, grab: grab, lost: false };
    if (event.operation === 'STORE') {
      op.lost = event.lost.length > 0;
      gone = op.lost ? { value: event.before, owner: owner } : null;
      owner = op.who;
    }
    if (nextOperation(state, id) === 'UNLOCK') act(id);
    ops.push(op);
    frames.push({ shared: state.counter, owner: owner, A: state.threads[0].register, B: state.threads[1].register, key: callName(state.lock), gone: gone });
  }
  const second = ops.findIndex((op, i) => op.op === 'LOAD' && ops.slice(0, i).some(item => item.op === 'LOAD'));
  return { ops: ops, frames: frames, waits: waits, state: state, done: isSyncDone(state), lost: ops.some(op => op.lost), cause: second + 1 };
}

function syncStory() {
  const WORDS = { LOAD: '讀取', ADD: '加1', STORE: '寫回' };
  const IDS = { A: 1, B: 2 };
  const DEMO = [1, 2, 1, 2, 1, 2];
  const DEMO_LOCK = [1, 2, 1, 1, 2, 2, 2];
  const other = who => (who === 'A' ? 'B' : 'A');
  const counter = () => table.stage.counter.state;
  const quick = { ops: rehearse('none', DEMO).ops.map(op => Object.assign({}, op, { lost: false })), frames: rehearse('none', DEMO).frames.map(frame => Object.assign({}, frame, { gone: null })) };
  let broke = [];
  let fixed = [];
  let locked = [];
  let look = 6;

  const finished = (list, lost) => { const show = rehearse('none', list); return show.done && show.lost === lost; };
  const broken = () => (finished(broke, true) ? broke : DEMO);
  const describe = op => op.who + (op.op === 'LOAD' ? '讀到' + op.value : op.op === 'ADD' ? '手上的' + op.before + '變成' + op.value : '寫回' + op.value);
  const reason = show => {
    const late = show.lost ? show.ops[show.cause - 1].who : show.ops[5].who;
    return show.lost ? late + '讀的時候，' + other(late) + '還沒寫回去，所以抄到的是舊的0。' : other(late) + '三步都做完才換' + late + '，' + late + '讀到的已經是' + other(late) + '寫好的1。';
  };

  function set(show, at, more) {
    table.bring('sync');
    Object.assign(counter(), { ops: show.ops, frames: show.frames, at: at, people: ['A', 'B'], photos: { A: 1, B: 1 }, shown: 1, key: 0, want: { A: 0, B: 0 }, look: null }, more);
    slide('duel', guide.step === versus ? 1 : 0, .7);
  }
  function slide(name, to, seconds, done) {
    const state = counter();
    if (state[name] === to) { if (done) done(); return; }
    glide(state[name], to, seconds, value => { state[name] = value; }, { done: done });
  }
  const lastFrame = () => counter().frames[Math.min(Math.floor(counter().at + 1e-6), counter().frames.length - 1)];
  const landing = () => { const { ops, at } = counter(); const op = ops[Math.floor(at)]; return Boolean(op) && op.op === 'STORE' && at % 1 > .2 && at % 1 < .86; };
  const lately = () => { const { ops, at } = counter(); return ops[Math.min(ops.length, Math.floor(at + .15)) - 1]; };
  function heard(place) {
    const { ops } = counter();
    const op = lately();
    if (!op) return guide.step.halted === place ? { text: place + '在等鑰匙', hot: true } : null;
    if (place === 'plate') return op.op === 'STORE' ? { text: op.who + '寫回' + op.value, hot: true } : guide.step === three ? { text: '還是0', hot: false } : null;
    if (guide.step.halted === place) return { text: place + '在等鑰匙', hot: true };
    const mine = ops.slice(0, ops.indexOf(op) + 1).filter(item => item.who === place).pop();
    if (!mine || mine.op === 'STORE') return mine ? { text: place + '寫完了', hot: false } : null;
    const same = mine.op === 'LOAD' && ops.slice(0, ops.indexOf(mine)).some(item => item.op === 'LOAD' && item.value === mine.value);
    return { text: mine.op === 'LOAD' ? place + (same ? '也' : '') + '抄到' + mine.value : place + (squeezed() ? '' : '手上') + '變成' + mine.value, hot: mine === op };
  }
  const names = extra => label([
    { at: '@plate', text: '計數器', when: () => !landing(), cue: () => heard('plate') },
    { at: '@trayA', text: 'A手上', look: 'a', when: () => counter().people.includes('A'), cue: () => heard('A') },
    { at: '@trayB', text: 'B手上', look: 'b', when: () => counter().people.includes('B'), cue: () => heard('B') },
    { at: '@gone', text: '被覆蓋的舊值', cue: () => { const op = lately(); return op && op.lost ? { text: other(op.who) + '寫的' + op.before + '被蓋掉了', hot: true } : null; }, look: 'hot side', when: () => !guide.reel && guide.step !== rewind && lastFrame().gone !== null },
    ...(extra || [])
  ]);
  const keyName = ready => ({ at: '@key', text: '鑰匙', look: 'side beside' + (ready ? ' below' : ''), when: () => (counter().at === 0) === ready && counter().key > .95 && !guide.reel && lastFrame().key === null && lastFrame().gone === null });

  const missing = {
    name: '少了一張', camera: 'count', travel: 1.8,
    enter() {
      const done = guide.jump;
      set(quick, done ? 6 : 0, { photos: { A: done ? 1 : 0, B: done ? 1 : 0 }, shown: done ? 0 : counter().shown });
      slide('shown', 0, .5);
      label([{ at: '@plate', text: '完成幾張', when: () => !landing() }, { at: '@photoA', text: 'A負責這張', look: 'a' }, { at: '@photoB', text: 'B負責這張', look: 'b' }]);
      if (done) { this.ask(); return; }
      tell('有兩張圖片要處理，A和B各做一張', '每做完一張，程式就把中間的數字加1。兩張都做完，應該是多少？');
      free({ text: '開始處理', act: () => this.run() });
    },
    run() {
      lead('中間的數字最後是多少？', () => {
        glide(0, 1, 2, value => { counter().photos = { A: value, B: clamp(value * 1.08 - .08, 0, 1) }; });
        later(2.1, () => rollTo(6, () => later(.9, () => this.ask()), 1.8));
      });
    },
    ask() {
      guide.replay = () => { set(quick, 0, { photos: { A: 0, B: 0 }, shown: 0 }); this.run(); };
      tell('兩張都做完了，怎麼只記到1張？', '加了兩次，應該是2才對。');
      free(next('放慢，看它怎麼加的'));
    }
  };

  const three = {
    name: '加1有三步', camera: 'count',
    enter() {
      set(rehearse('none', [1, 1, 1]), 0, { people: ['A'], photos: { A: 1, B: 0 }, shown: counter().shown });
      slide('shown', 1, .6);
      names();
      tell('先看A一個人怎麼把數字加1', '這次把加1拆成三步，中間還有A手上的數字。哪個數字會先變？');
      if (guide.jump) { counter().at = 3; this.done(); return; }
      free({ text: '看A做三步', act: () => this.go(0) });
    },
    go(done) {
      hold();
      if (done === 0) watch('哪個數字會先變？');
      rollTo(done + 1, () => later(calm() ? 0 : [1.1, 1.3, .9][done], () => { if (done === 2) this.done(); else this.go(done + 1); }));
    },
    done() {
      guide.replay = () => { rewinding('哪個數字會先變？'); rollTo(0, () => this.go(0)); };
      tell('三步都做完，計數器才變成1', '先抄一份，在自己手上加1，最後才寫回去。前兩步計數器都還是0，別人也看不到A手上的數字。');
      free(next('那兩個人一起加呢？'));
    },
    touch(id) { const main = $('#acts .main'); if (id === 'A' && !guide.busy && main && counter().at < 1) main.click(); },
    hover(id) { const can = id === 'A' && !guide.busy && counter().at < 1; counter().want.A = can ? 1 : 0; app.scene.wake(); return can; }
  };

  function player(mode, list) {
    return {
      open: false, halted: null,
      play: () => rehearse(mode, list()),
      begin(more) {
        list().length = 0;
        this.halted = null;
        const start = () => { set(this.play(), 0, more); this.ready(); };
        if (guide.jump) { start(); return; }
        rewinding();
        rollTo(0, start);
      },
      turns() {
        const show = this.play();
        const words = who => {
          const op = nextOperation(show.state, IDS[who]);
          if (show.state.threads[IDS[who] - 1].waiting) return who + '在等鑰匙';
          return op === null ? who + '做完了' : who + '：' + (op === 'LOCK' ? '拿鑰匙' : WORDS[op]);
        };
        const kept = document.activeElement && document.activeElement.dataset.who;
        free(...['A', 'B'].map(who => ({ choice: true, text: words(who), off: !canStepSync(show.state, IDS[who]), act: () => this.touch(who) })));
        all('#acts .choice').forEach((node, i) => { node.dataset.who = 'AB'[i]; node.classList.add('ab'[i]); });
        const again = kept && $('#acts [data-who=' + kept + ']:not([disabled])');
        if (again) again.focus({ preventScroll: true });
      },
      touch(who) {
        const before = this.play();
        if (guide.busy || !this.open || !IDS[who] || !canStepSync(before.state, IDS[who])) return;
        list().push(IDS[who]);
        const show = this.play();
        Object.assign(counter(), { ops: show.ops, frames: show.frames });
        counter().want[who] = 0;
        if (show.ops.length === before.ops.length) {
          counter().shake[who] = 1;
          playSound('stop');
          app.scene.wake();
          this.halted = who;
          this.turns();
          return;
        }
        if (!show.state.threads.some(thread => thread.waiting)) this.halted = null;
        if (show.done) { this.open = false; hold(); watch('看最後的計數器'); }
        rollTo(show.ops.length, () => { if (show.done) later(calm() ? 0 : 1.2, () => { this.offerAgain(show); this.finish(show); }); });
        if (!show.done) this.turns();
      },
      offerAgain(show) {
        guide.replay = () => {
          hold();
          watch('第二個人抄走的是舊的還是新的？');
          rollTo(0, () => rollTo(show.ops.length, () => later(calm() ? 0 : 1.2, () => { this.offerAgain(show); this.finish(show); }), .8));
        };
      },
      hover(id) {
        const can = Boolean(this.open && IDS[id] && canStepSync(this.play().state, IDS[id]));
        for (const who of ['A', 'B']) counter().want[who] = can && who === id ? 1 : 0;
        app.scene.wake();
        return can;
      }
    };
  }
  const railName = { at: '@rail', text: () => (short() ? '一次只做一步' : '一個核心，一次只做一步'), look: 'head', when: () => counter().ops.length === 0 };

  const breaker = Object.assign(player('none', () => broke), {
    name: '讓它少算一次', camera: 'count',
    enter() {
      this.open = false;
      names([railName]);
      const mine = this.play();
      if (guide.jump && mine.done) { set(mine, 6); this.finish(mine); return; }
      this.begin();
    },
    ready() {
      this.open = true;
      tell('換你決定輪到誰，試著讓它只算到1', '一個核心一次只做一步，可是做到一半就可能換另一個人。點A或B，他就做下一步。');
      this.turns();
    },
    finish(show) {
      this.open = false;
      const last = show.ops[5].who;
      const again = { text: '再排一次', act: () => this.begin() };
      if (show.lost) {
        tell('加了兩次，計數器只有1', last + '不知道' + other(last) + '已經改過，把自己算的1寫回同一個地方，' + other(last) + '寫的1就不見了。');
        free(Object.assign(again, { quiet: true }), next('倒回去找是哪一步'));
      } else {
        tell('這次是2，沒有少算', reason(show) + '試試看做到一半就換人。');
        free(Object.assign(next('看一個會少算的'), { quiet: true }), again);
      }
    }
  });

  const rewind = {
    name: '倒帶找原因', camera: 'count',
    enter() {
      const show = rehearse('none', broken());
      this.found = false;
      this.show = show;
      look = 6;
      const told = () => '第' + look + '步' + (squeezed() && narrow() ? '' : '：' + describe(show.ops[look - 1])), looking = () => look > 0 && !guide.busy;
      names([{ at: () => '@next' + (look - 1), text: told, look: 'hot side beside', when: () => !narrow() && looking() }, { at: () => '@slot' + (look - 1), text: told, look: 'hot', when: () => narrow() && looking() }]);
      if (guide.jump || broken() === broke) { set(show, 6); this.ask(); return; }
      hold();
      watch('兩個人輪流，看他們各抄到多少');
      rollTo(0, () => { set(show, 0); rollTo(6, () => this.ask()); });
    },
    ask() {
      this.look();
      this.steer();
    },
    look() {
      const op = this.show.ops[look - 1];
      const now = this.show.frames[look];
      const hands = ['A', 'B'].map(who => who + (now[who] === null ? '還沒讀' : '手上是' + now[who])).join('，');
      tell('哪一步讓兩個人都拿到舊的數字？', '第' + look + '步，' + describe(op) + '。這時候' + hands + '，計數器是' + now.shared + '。');
    },
    steer() {
      counter().look = look - 1;
      free({ choice: true, text: '倒回一步', off: look <= 1, act: () => this.move(look - 1) }, { choice: true, text: '前進一步', off: look >= 6, act: () => this.move(look + 1) },
        { text: '就是第' + look + '步', act: () => this.judge() }, { quiet: true, text: '直接看答案', act: () => { this.move(this.show.cause); this.judge(); } });
      app.scene.wake();
    },
    move(place) { look = clamp(place, 1, 6); rollTo(look, null, SEEK); this.look(); this.steer(); },
    touch(id) { if (!guide.busy && !this.found && id.startsWith('slot')) this.move(Number(id.slice(4)) + 1); },
    hover(id) { return Boolean(id && id.startsWith('slot') && !this.found); },
    judge() {
      const op = this.show.ops[look - 1];
      const mate = other(op.who);
      if (look === this.show.cause) {
        this.found = true;
        tell(op.who + '讀得太早了，' + mate + '還沒寫回去', op.who + '抄到的是舊的0，後面只能算出1。最後那次覆蓋看得最清楚，但問題在這一步就種下了。');
        free(next('知道了，換我排出2'));
        return;
      }
      const back = '兩個人早就都抄走0了。往前倒帶，是哪一步變成這樣的？';
      const hint = op.op === 'LOAD' ? ['這時候只有' + op.who + '讀了，還沒出事', '再往後看，' + mate + '讀的時候，中間的數字是多少？']
        : op.op === 'ADD' ? (look < this.show.cause ? [op.who + '加1沒有做錯，可是還沒寫回去', op.who + '手上已經是1，中間還是0。接下來是誰又讀到0？'] : ['加1是在自己手上做的，沒有做錯', back])
          : op.lost ? ['這一步看得到數字被蓋掉，可是更早就注定了', back] : ['寫回1沒有錯，' + op.who + '本來就該寫1', '可是' + back];
      tell(hint[0], hint[1]);
      this.steer();
    }
  };

  const fixer = Object.assign(player('none', () => fixed), {
    name: '不用鎖得到2', camera: 'count',
    enter() {
      this.open = false;
      names([railName]);
      const mine = this.play();
      if (guide.jump && mine.done) { set(mine, 6); this.finish(mine); return; }
      this.begin();
    },
    ready() {
      this.open = true;
      tell('這次排出2，兩次都要算到', '一樣是六步，只能換順序。');
      this.turns();
    },
    finish(show) {
      this.open = false;
      const again = { text: '再排一次', act: () => this.begin() };
      if (show.lost) {
        tell('還是只有1', '第' + show.cause + '步' + reason(show));
        free(Object.assign(next('直接往下看'), { quiet: true }), again);
      } else {
        tell('這次是2，兩次都算到了', reason(show));
        free(Object.assign(again, { quiet: true }), next('那每次都會這麼剛好嗎？'));
      }
    }
  });

  const twenty = {
    name: '20種排法', camera: 'count',
    enter() {
      set(rehearse('none', finished(fixed, false) ? fixed : broken()), 6);
      this.list = listSyncOrders({ mode: 'none' });
      this.mine = [];
      if (finished(broke, true)) this.mine.push([broke.join(), '你讓它少算的']);
      if (finished(fixed, false)) this.mine.push([fixed.join(), '你排出2的']);
      if (guide.jump) { this.all(this.guess); return; }
      const own = [finished(broke, true) ? this.mine[0] : [DEMO.join(), '會少算的例子'], finished(fixed, false) ? this.mine[this.mine.length - 1] : ['1,1,1,2,2,2', '不會少算的例子']];
      tell('這六步有' + this.list.length + '種排法，猜猜看有幾種會得到2？', '上面是' + (this.mine.length === 2 ? '你剛剛排的' : '其中') + '2種。一排就是從頭到尾做一次，左邊先做，最右邊是結果。');
      free(...[2, 10, 18].map(count => ({ choice: true, text: count + '種', act: () => this.all(count) })), { quiet: true, text: '直接看答案', act: () => this.all() });
      showOrders(own.map(([order]) => this.list.find(item => item.order.join() === order)), own, item => this.replay(item));
    },
    all(guess) {
      this.guess = guess;
      const good = this.list.filter(item => item.counter === 2).length;
      label([]);
      tell(guess === undefined ? '全部有' + this.list.length + '種，只有' + good + '種會得到2' : guess === good ? '猜對了，只有' + good + '種會得到2' : '你猜' + guess + '種，只有' + good + '種會得到2',
        '這' + good + '種都是做完三步才換人。換人通常由作業系統安排，程式不能假設自己做得完。點一排放到桌上播。');
      free(next('怎樣才能不管順序都是2？'));
      showOrders(this.list, this.mine, item => this.replay(item), true);
    },
    replay(item) {
      const show = rehearse('none', item.order);
      $('#orders').hidden = true;
      hold();
      set(show, 0);
      names();
      watch('順序是' + item.order.map(id => 'AB'[id - 1]).join('、') + '，看他們各抄到多少');
      rollTo(6, () => later(calm() ? 0 : 1, () => {
        guide.replay = () => this.replay(item);
        tell('照這個順序，結果是' + item.counter, (show.lost ? '第' + show.cause + '步' : '') + reason(show));
        free({ text: '回到20種', act: () => this.all(this.guess) });
      }));
    }
  };

  const where = {
    name: '鑰匙要管哪幾步', camera: 'count',
    enter() {
      this.tried = [];
      names([keyName(true), keyName(false)]);
      const start = () => { set(rehearse('none', []), 0, { key: counter().key }); slide('key', 1, .8, () => { playSound('key'); this.ask(); }); };
      if (guide.jump) { start(); return; }
      hold();
      watch('加一把鑰匙，拿到的人才能做');
      rollTo(0, start);
    },
    ask() {
      tell('加一把鑰匙，拿到的人才能做。要管哪幾步？', '沒拿到的就要等他還回來。選一種，用一樣的順序再跑一次。第二個人會抄到多少？');
      this.offer();
    },
    offer() {
      const choice = (mode, text) => ({ choice: true, text: text, off: this.tried.includes(mode), act: () => this.test(mode) });
      free(choice('load', '只管讀取'), choice('store', '只管寫回'), { choice: true, text: '從讀取管到寫回', act: next('').act });
    },
    test(mode) {
      const show = rehearse(mode, broken());
      const late = show.ops[show.cause - 1].who;
      if (!this.tried.includes(mode)) this.tried.push(mode);
      hold();
      watch('第二個人會抄到多少？');
      rollTo(0, () => { set(show, 0, { key: 1 }); rollTo(6, () => later(calm() ? 0 : 1.1, () => {
        guide.replay = () => this.test(mode);
        tell(mode === 'load' ? '只管讀取，還是少算了' : '只管寫回，還是少算了', mode === 'load' ? other(late) + '讀完就把鑰匙還了，還沒寫回去，' + late + '就跟著抄到舊的0。' : '寫回的時候確實沒人插隊，可是' + late + '早就抄到舊的0了。');
        this.offer();
      }), 1.1); });
    }
  };

  const lock = Object.assign(player('mutex', () => locked), {
    name: '三步都管', camera: 'count',
    enter() {
      this.open = false;
      names([keyName(true), keyName(false)]);
      const mine = this.play();
      if (guide.jump && mine.done) { set(mine, 6, { key: 1 }); this.finish(mine); return; }
      this.begin({ key: 1 });
    },
    ready() {
      this.open = true;
      tell('三步都管，試試看還能不能讓它少算', '讀取前先拿鑰匙，寫回後才還。一樣點A或B。');
      this.turns();
    },
    finish(show) {
      this.open = false;
      const last = show.ops[5].who;
      tell('這次是2，怎麼點都一樣', (show.waits.length ? '你中間點了' + show.waits[0].who + '，可是鑰匙在' + other(show.waits[0].who) + '那裡，進不去。' : '') + last + '要等' + other(last) + '寫回去才能讀，讀到的一定是1。');
      free({ quiet: true, text: '再試一次', act: () => this.begin({ key: 1 }) }, next('跟沒有鑰匙的比一比'));
    }
  });

  const versus = {
    name: '有鎖和沒有鎖', camera: 'count',
    enter() {
      const loose = rehearse('none', broken());
      const tight = rehearse('mutex', rehearse('mutex', locked).done ? locked : DEMO_LOCK);
      const last = tight.ops[5].who;
      settleTo(() => set(loose, 6, { rows: [loose, tight] }));
      label([{ at: '@lineA', text: '沒有鎖', look: 'head' }, { at: '@lineB', text: () => (squeezed() ? '有鎖，' + last + '在等鑰匙' : '有鎖'), look: 'head' }, { at: () => (short() ? '@besideA' : '@sumA'), text: '少算1', look: 'hot flank' }, { at: () => (short() ? '@besideB' : '@sumB'), text: '正確', look: 'flank' }, { at: '@hold', text: last + '在等鑰匙', look: last.toLowerCase(), when: () => !squeezed() }]);
      tell('這把鑰匙，在電腦裡叫做「鎖」', '兩邊都先拿同一把鎖，就不會互相覆蓋。代價是' + last + '得等' + other(last) + '做完這三步。處理圖片不用鎖，還是可以各做各的。');
      free(next('這些東西有名字嗎？'));
    }
  };

  const title = {
    name: 'Race Condition', camera: 'count',
    enter() {
      set(rehearse('none', broken()), 6);
      label([{ at: '@plate', text: () => (squat() ? '記憶體' : short() ? '在記憶體' : '計數器：放在記憶體') }, { at: '@trayA', text: 'A的暫存器', look: 'a' }, { at: '@trayB', text: 'B的暫存器', look: 'b' }]);
      tell('結果跟著時機變，叫做競爭情況（Race Condition）', 'A和B是同一個行程（Process）裡的兩條執行路線，叫執行緒（Thread）。各做各的，卻共用計數器，先後又沒協調。就算剛好得到2，問題還是在。');
      free(next('那把鑰匙呢？'));
    }
  };

  const ending = {
    name: '程序同步', camera: 'count',
    enter() {
      set(rehearse('mutex', rehearse('mutex', locked).done ? locked : DEMO_LOCK), 6, { key: 1 });
      app.done.sync = true;
      label([{ at: '@plate', text: '共用的資料' }, { at: () => (document.body.classList.contains('tiny') ? '@keytop' : '@key'), text: () => (narrow() ? '鎖' : '互斥鎖'), look: 'side beside above' }]);
      tell('該等的等，該做的做，叫程序同步（Synchronization）', '用鎖輪流改只是其中一種做法。這種鎖叫互斥鎖（Mutex），拿著它做的三步叫臨界區間（Critical Section），少鎖一步還是可能算錯。');
      free({ quiet: true, text: '從頭再玩', act: () => { broke = []; fixed = []; locked = []; toStep(0); } }, { choice: true, text: '如果有兩把鑰匙呢？', act: () => openStation('lock') }, { text: '第3站：記憶體滿了怎麼辦？', act: () => openStation('page') });
    }
  };

  return [missing, three, breaker, rewind, fixer, twenty, where, lock, versus, title, ending];
}

function showOrders(list, marks, pick, all) {
  const box = $('#orders');
  const note = item => { const found = marks.find(mark => mark[0] === item.order.join()); return found ? found[1] : ''; };
  const read = item => item.order.map(id => 'AB'[id - 1]).join('') + '，結果是' + item.counter + (note(item) ? '，' + note(item) : '');
  const NAMES = ['讀取', '加1', '寫回'];
  const spell = item => { const did = [0, 0]; return item.order.map(id => 'AB'[id - 1] + NAMES[did[id - 1]++]).join('，'); };
  const rule = '數的是排法，不是機率。20種不會一樣常發生，不能說有九成會出錯。';
  const line = el('p', { class: 'spell' }, rule);
  const show = item => { line.textContent = item ? spell(item) : rule; line.classList.toggle('on', Boolean(item)); };
  box.hidden = false;
  box.classList.toggle('few', !all);
  box.replaceChildren(...[el('div', {}, list.map((item, i) => el('button', { class: (item.counter === 2 ? 'good' : '') + (note(item) && all ? ' mine' : ''), style: '--i:' + i, 'aria-label': read(item) + '。' + spell(item), onclick: () => pick(item), onpointerenter: () => show(item), onpointerleave: () => show(null), onfocus: () => show(item), onblur: () => show(null) },
    all ? null : el('small', {}, note(item)), item.order.map(id => el('i', { class: 'ab'[id - 1] })), el('b', {}, String(item.counter))))),
  all ? line : null,
  all ? el('details', {}, el('summary', {}, '為什麼剛好20種？'), '每個人的三步，先後順序是固定的。六個位置裡選三個給A，剩下的就是B：6×5×4÷（3×2×1）＝20，數學寫成C(6,3)。') : null].filter(Boolean));
  fitOrders();
}

function fitOrders() {
  const box = $('#orders');
  box.style.removeProperty('--row');
  if (box.hidden || box.classList.contains('few') || !(narrow() || short())) return;
  const area = sceneArea();
  const rows = narrow() ? 10 : 5;
  const other = box.offsetHeight - box.firstElementChild.offsetHeight;
  const gaps = parseFloat(getComputedStyle(box.firstElementChild).rowGap) * (rows - 1);
  box.style.setProperty('--row', clamp((area.y + area.h - 6 - box.offsetTop - other - gaps) / rows, 20, 44) + 'px');
}
