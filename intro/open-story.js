/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
function openStory() {
  const desk = () => table.stage.open.state;
  const facts = () => table.stage.open.now();
  const no = i => table.stage.open.numbers[i];
  const FRESH = 2;
  let closed = null;
  const gone = () => closed || 0;
  const kept = () => 1 - gone();
  const wait = (seconds, act) => later(calm() ? 0 : seconds, act);

  const open = (slot, rate) => ({ op: 'open', slot: slot, rate: rate, cues: [[.34, 'drop'], [.59, 'tick'], [.84, 'drop']] });
  const move = (to, more) => Object.assign({ op: 'move', to: to, rate: .92, cues: [[.12, 'lift'], [.76, 'drop']] }, more);
  function everything() {
    const a = kept(), b = FRESH;
    return [
      open(0, .34), open(1, .46), { op: 'close', slot: gone(), rate: .6, cues: [[.2, 'lift']] }, open(b, .5),
      move({ [a]: 'cpu', [b]: 'ready' }), move({ [b]: 'cpu', [a]: 'ready' }), move({ [a]: 'cpu', [b]: 'ready' }), move({ [b]: 'cpu', [a]: 'wait' }, { read: a }), { op: 'fetch', slot: a, rate: .6, cues: [[.78, 'drop']] }, move({ [a]: 'ready' }),
      move({ [a]: 'home', [b]: 'home' }), { op: 'inside', shared: [4, 5], down: 6, play: 3, rate: 9 },
      { op: 'run', load: 6, play: 4, rate: .5, cues: [[.45, 'drop'], [.88, 'tick']] }, { op: 'run', load: 7, play: 5, rate: .5, cues: [[.45, 'drop'], [.88, 'tick']] }, { op: 'run', play: 6, cut: true, rate: .42, cues: [[.88, 'tick']] }
    ];
  }
  const AT = { one: 1, two: 2, less: 3, three: 4, turns: 7, read: 8, back: 9, queue: 10, home: 11, inside: 12, busy: 14, cut: 15 };
  const pace = at => (backing() ? 1.3 : (desk().ops[Math.floor(at)] || { rate: 1 }).rate);

  function lay(at, more, clock) {
    table.bring('open');
    const state = desk();
    Object.assign(state, { ops: everything(), at: at, pace: pace, strip: 0, split: 0, zoom: 0, who: kept(), want: {}, lift: {}, spent: 0 }, more);
    if (clock) state.clock = clock.map((second, i) => (facts().life[i] === 1 ? Math.max(second, state.clock[i]) : second));
    guide.dims = [];
    app.scene.wake();
  }
  function slide(name, to, seconds, done) {
    const state = desk();
    if (state[name] === to) { if (done) done(); return; }
    glide(state[name], to, seconds, value => { state[name] = value; }, { done: done });
  }
  function roll(to, done, clock) {
    desk().spent = 0;
    rollTo(to, () => { if (clock && calm()) desk().clock = desk().clock.map((second, i) => Math.max(second, clock[i])); done(); });
  }
  const back = (to, done) => { desk().spent = 0; circle([]); rollTo(to, done, 1); };
  function circle(ids) {
    guide.dims = ids.length ? [{ kind: 'area', points: () => ids.map(id => table.stage.open.outline(id).map(app.scene.project)) }] : [];
    app.scene.wake();
  }
  function lift(id, allowed) {
    const on = !guide.busy && id && allowed.includes(id);
    desk().want = Object.fromEntries(['app', 'film', 'proc0', 'proc1', 'proc2', 'down', 'play'].map(name => [name, on && name === id ? 1 : 0]));
    app.scene.wake();
    return Boolean(on);
  }
  const during = step => { const at = desk().at; return at > step && at < step + 1 ? at - step : -1; };
  const between = (value, from, to) => value >= from && value < to;
  const told = (text, hot = true) => ({ text: text, hot: hot });
  const moving = step => { const t = during(step); return between(t, .02, .5) ? told('播放器：搬一份過去') : between(t, .58, .92) ? told('影片：搬一部分過去') : null; };
  const tight = () => short() && innerWidth < 660;
  const both = (name, term) => () => (tight() ? name : name + ' ' + term);
  const filmTags = (when, text = both('資料', 'Data')) => [{ at: '@film', text: text, when: () => narrow() && when() }, { at: '@underfilm', text: text, look: 'low', when: () => !narrow() && when() }];

  const first = {
    name: '打開播放器', camera: 'open', travel: 1.8,
    enter() {
      this.met = false;
      label([
        { at: '@ssd', text: 'SSD', cue: () => moving(0), when: () => desk().at < 1 },
        { at: '@memory', text: '記憶體', when: () => desk().at < .5 },
        { at: '@app', text: both('程式', 'Program'), when: () => desk().at >= 1 },
        ...filmTags(() => desk().at >= 1 || (this.met && desk().at === 0)),
        { at: '@proc0', text: both('行程', 'Process'), look: 'hot', when: () => desk().at >= 1 }
      ]);
      if (guide.jump) { lay(AT.one, {}, [9, 0, 0]); this.done(); return; }
      closed = null;
      desk().clock = [0, 0, 0];
      lay(0);
      this.ask();
    },
    ask() {
      guide.replay = null;
      tell('想看影片，要打開哪一個？', 'SSD裡有兩個檔案。點桌上的，或下面的按鈕都可以。');
      free({ choice: true, text: '播放器', act: () => this.choose('app') }, { choice: true, text: '影片', act: () => this.choose('film') });
    },
    touch(id) { if (!guide.busy && desk().at === 0 && (id === 'app' || id === 'film')) this.choose(id); },
    hover(id) { return lift(id, desk().at === 0 ? ['app', 'film'] : []); },
    choose(id) {
      lift(null, []);
      if (id === 'film') {
        this.met = true;
        tell('影片是資料（Data），自己不會播', '平常點影片就能看，是因為電腦幫你打開了播放器。再點另一個試試。');
        free({ choice: true, text: '播放器', act: () => this.choose('app') });
        return;
      }
      this.met = false;
      this.play();
    },
    play() {
      lead('打開以後，記憶體會多出什麼？', () => roll(AT.one, () => wait(.7, () => this.done()), [9, 0, 0]));
    },
    done() {
      guide.replay = () => { rewinding('打開以後，記憶體會多出什麼？'); back(0, () => { desk().clock = [0, 0, 0]; this.play(); }); };
      tell('記憶體裡多了一個行程（Process）', '播放器是程式（Program），平常放在SSD。打開以後，用到的部分搬進記憶體執行，這一次執行就叫行程。');
      free(next('再打開一次'));
    }
  };

  const second = {
    name: '再打開一次', camera: 'open',
    enter() {
      label([
        { at: '@ssd', text: () => (desk().at >= AT.two ? 'SSD：還是一份' : 'SSD'), cue: () => moving(1) },
        { at: '@memory', text: () => '記憶體：' + (desk().at >= AT.two ? '兩個行程' : '一個行程') }
      ]);
      if (guide.jump) { lay(AT.two, {}, [26, 8, 0]); this.show(false); return; }
      this.guess = undefined;
      lay(AT.one, {}, [9, 0, 0]);
      tell('再打開一次，SSD裡的播放器會變兩份嗎？', '這個播放器每打開一次，就會多一個行程。先猜猜看。');
      free({ choice: true, text: '會，變兩份', act: () => this.go(false) }, { choice: true, text: '不會，還是一份', act: () => this.go(true) }, { quiet: true, text: '直接看答案', act: () => this.go() });
    },
    touch(id) { if (id === 'app' && !guide.busy && desk().at === AT.one) this.go(); },
    hover(id) { return lift(id, desk().at === AT.one ? ['app'] : []); },
    go(guess, more = false) {
      this.guess = guess;
      lift(null, []);
      lead('SSD和記憶體，哪一邊會變多？', () => roll(AT.two, () => wait(.7, () => this.show(more)), [26, 8, 0]));
    },
    show(more) {
      guide.replay = () => { rewinding('SSD和記憶體，哪一邊會變多？'); back(AT.one, () => { desk().clock[1] = 0; this.go(this.guess, more); }); };
      circle(more ? [] : ['tag0', 'tag1']);
      if (more) tell('不一定，要看那個程式怎麼做', '有的程式再點一次，只會跳回原本的視窗。瀏覽器才打開一次，就可能有好幾個行程。');
      else tell((this.guess === undefined ? '' : this.guess ? '猜對了，' : '跟你猜的不一樣，') + 'SSD還是一份，記憶體有兩個行程', '播的是同一支影片，各播各的。每個行程都有自己的編號，叫PID（Process\u00a0ID）。');
      free({ quiet: true, icon: 'book', open: more, text: more ? '收起來' : '真的電腦都這樣嗎？', act: () => { this.show(!more); $('#acts [aria-expanded]').focus({ preventScroll: true }); } }, next('關掉一個呢？'));
    }
  };

  const third = {
    name: '關掉一個', camera: 'open',
    enter() {
      label([
        { at: '@ssd', text: () => (desk().at >= AT.less ? 'SSD：程式還在' : 'SSD'), cue: () => moving(3) },
        { at: () => '@proc' + kept(), text: '還在播', when: () => desk().at >= AT.less && desk().at < AT.three },
        { at: () => '@end' + gone(), text: '已結束', look: 'over', when: () => facts().life[gone()] === 2 },
        { at: '@proc' + FRESH, text: '新的行程', look: 'hot', when: () => desk().at >= AT.three }
      ]);
      if (guide.jump && closed !== null) { lay(AT.three, {}, [42, 24, 7]); this.done(); return; }
      this.ask();
    },
    ask() {
      guide.replay = null;
      lay(AT.two, {}, [26, 8, 0]);
      tell('選一個關掉，另一個會跟著停嗎？', '點桌上的播放器，或下面的按鈕。');
      free(...[0, 1].map(i => ({ choice: true, text: '關掉' + no(i), act: () => this.close(i) })));
    },
    touch(id) { if (!guide.busy && desk().at === AT.two && (id === 'proc0' || id === 'proc1')) this.close(Number(id[4])); },
    hover(id) { return lift(id, desk().at === AT.two ? ['proc0', 'proc1'] : []); },
    close(i) {
      closed = i;
      lift(null, []);
      desk().ops = everything();
      desk().who = kept();
      lead(no(1 - i) + '會跟著停嗎？', () => roll(AT.less, () => wait(1, () => this.less()), [34, 16, 0]));
    },
    less() {
      guide.replay = () => { rewinding(no(kept()) + '會跟著停嗎？'); back(AT.two, () => this.close(closed)); };
      tell(no(gone()) + '結束了，' + no(kept()) + '還在播', '關掉一個，另一個不受影響。' + no(gone()) + '用的記憶體還回去了，SSD裡的播放器也還在。');
      free({ text: '再打開一次', act: () => this.again() });
    },
    again() {
      desk().clock[FRESH] = 0;
      lead('會是' + no(gone()) + '回來嗎？', () => roll(AT.three, () => wait(.6, () => this.done()), [42, 24, 7]));
    },
    done() {
      guide.replay = () => { rewinding('會是' + no(gone()) + '回來嗎？'); back(AT.less, () => this.again()); };
      circle(['tag' + FRESH]);
      tell('這次的編號是' + no(FRESH) + '，不是' + no(gone()) + '回來', '每打開一次，都是一次新的執行。' + no(gone()) + '這個編號，之後可能再給別的行程用。');
      free(next('怎麼一起播？'));
    }
  };

  const turns = {
    name: '輪流用CPU', camera: 'turns', travel: 1.4,
    enter() {
      this.named = false;
      const on = () => facts().spot.indexOf('cpu');
      const swap = () => { const at = desk().at, op = desk().ops[Math.floor(at)]; return at > Math.floor(at) && op.op === 'move' && between(at % 1, .2, .74) && op.to[on()] !== undefined; };
      label([
        { at: '@ready', text: () => (this.named ? '就緒 Ready' : '排隊等CPU') },
        { at: '@cpu', text: () => (this.named ? (tight() ? '執行 Running' : '執行中 Running') : on() < 0 ? 'CPU' : swap() ? 'CPU：換人' : (narrow() || tight() ? 'CPU：' : 'CPU：在做') + no(on())) },
        { at: '@wait', text: () => (this.named ? '等待 Waiting' : '等檔案'), cue: () => (desk().at > AT.turns + .1 && desk().at <= AT.read ? told(no(kept()) + '要讀檔案') : null) },
        { at: () => (narrow() ? '@film' : '@ssd'), text: () => (narrow() ? '在讀檔案' : 'SSD：在讀檔案'), look: 'hot', when: () => facts().reading !== null },
        { at: () => '@proc' + kept(), text: '檔案讀好了', look: 'hot', when: () => desk().at === AT.back },
        { at: () => '@proc' + kept(), text: '還在記憶體裡', when: () => this.still && desk().at === AT.read },
        { at: () => '@end' + gone(), text: '已結束', look: 'over', when: () => !tight() }
      ]);
      this.still = false;
      if (guide.jump) { lay(AT.queue, { strip: 1 }, [50, 32, 15]); this.terms(); return; }
      lay(AT.three, {}, [42, 24, 7]);
      slide('strip', 1, .8);
      tell('兩個都在播，可是CPU只有一個', '這裡只放一個CPU，一次只能做一個。其實是輪流做，換得很快，看起來才像一起播。');
      free({ text: '放慢來看', act: () => this.go() });
    },
    go(done = () => this.ask()) {
      desk().strip = 1;
      const walk = list => { if (!list.length) { done(); return; } const [[to, rest], ...more] = list; roll(to, () => wait(rest, () => walk(more)), [50, 32, 15]); };
      lead('號碼牌在CPU上的，畫面才會動', () => walk([[AT.three + 1, 1.5], [AT.three + 2, 1.3], [AT.turns, 1.1], [AT.read, .8]]));
    },
    again(done) { return () => { this.still = false; circle([]); rewinding('號碼牌在CPU上的，畫面才會動'); settleTo(() => { desk().at = AT.three; }, () => this.go(done)); }; },
    ask() {
      guide.replay = this.again(() => this.ask());
      const a = no(kept()), b = no(FRESH);
      tell(a + '在等檔案，它還算行程嗎？', '檔案要從SSD慢慢拿。CPU不用陪它等，先換' + b + '做。');
      free({ choice: true, text: '還算', act: () => this.answer(true) }, { choice: true, text: '不算了', act: () => this.answer(false) });
    },
    answer(right) {
      guide.replay = this.again(() => this.answer(right));
      this.still = true;
      circle(['proc' + kept()]);
      tell((right ? '對，還算，' : '還是算，') + '它只是在等', no(kept()) + '的記憶體和編號都還在，檔案來了就能接著做。');
      free({ text: '等檔案讀好', act: () => this.read() });
    },
    read() {
      this.still = false;
      circle([]);
      lead('檔案讀好以後，會發生什麼事？', () => roll(AT.back, () => wait(.5, () => this.ready())));
    },
    ready() {
      guide.replay = () => { rewinding('檔案讀好以後，會發生什麼事？'); back(AT.read, () => this.read()); };
      tell('檔案讀好了，' + no(kept()) + '一定能用CPU嗎？', '現在CPU上還是' + no(FRESH) + '。');
      free({ choice: true, text: '一定能', act: () => this.line(false) }, { choice: true, text: '不一定', act: () => this.line(true) });
    },
    line(right, done = () => this.lined(right)) { lead(no(kept()) + '的號碼牌會去哪裡？', () => roll(AT.queue, () => wait(.6, done))); },
    lineAgain(right, done) { return () => { this.named = false; rewinding(no(kept()) + '的號碼牌會去哪裡？'); back(AT.back, () => this.line(right, done)); }; },
    lined(right) {
      guide.replay = this.lineAgain(right);
      tell((right ? '對，' : '') + '不一定，這次要先排隊', '接下來輪到誰，由排程器（Scheduler）決定。要是CPU剛好空著，也可能馬上輪到它。');
      free({ text: '它們叫什麼？', act: () => this.terms() });
    },
    terms() {
      guide.replay = this.lineAgain(true, () => this.terms());
      this.named = true;
      tell('等檔案和等CPU，是兩件不同的事', '等檔案的，CPU空著也沒辦法做，叫等待（Waiting）。只差CPU的，叫就緒（Ready）。');
      free(next('看看行程裡面'));
    }
  };

  const inside = {
    name: '打開看裡面', camera: 'inside', travel: 1.4,
    enter() {
      this.named = false;
      const near = () => desk().zoom > .95, cut = () => facts().cut;
      label([
        { at: '@inner', text: () => no(kept()) + (this.named ? '：一個行程' : '的裡面'), when: () => near() && !narrow() },
        { at: '@down', text: () => (this.named ? '執行緒：下載' : cut() ? '下載：在等網路' : '下載：第' + facts().down + '段'), look: 'pale', cue: () => (during(AT.busy) >= 0 && cut() ? told('網路斷了') : null), when: near },
        { at: '@play', text: () => (this.named ? '執行緒：播放' : '播放：第' + facts().play + '段'), look: 'pale', when: near },
        { at: '@undershare', text: '兩邊一起用', look: 'low', when: near },
        { at: () => '@proc' + kept(), text: '打開這一個', look: 'hot', when: () => desk().zoom < .01 && desk().at === AT.home && !guide.busy }
      ]);
      if (guide.jump) { lay(AT.cut, { split: 1, zoom: 1 }, [58, 40, 23]); this.terms(); return; }
      lay(AT.queue, { strip: 1 }, [50, 32, 15]);
      hold();
      watch('號碼牌先收回來');
      roll(AT.home, () => slide('strip', 0, .5, () => this.ask()));
    },
    ask() {
      guide.replay = null;
      tell(no(kept()) + '裡面，其實有兩件事在做', '這次改看網路上的影片，要一邊下載、一邊播。打開看看裡面。');
      free({ text: '打開' + no(kept()), act: () => this.look() });
    },
    touch(id) { if (id === 'proc' + kept() && !guide.busy && desk().at === AT.home) this.look(); },
    hover(id) { return lift(id, desk().at === AT.home ? ['proc' + kept()] : []); },
    look() {
      lift(null, []);
      hold();
      watch('下載和播放，各做到哪裡？');
      desk().at = AT.inside;
      slide('split', 1, 1);
      slide('zoom', 1, 1, () => wait(1, () => this.run()));
    },
    run() { roll(AT.busy, () => wait(.6, () => this.quiz())); },
    quiz() {
      guide.replay = () => { rewinding('下載和播放，各做到哪裡？'); back(AT.inside, () => this.run()); };
      tell('下載和播放各做各的，中間的影片一起用', '要是現在網路斷了，播放也會馬上停嗎？');
      free({ choice: true, text: '會馬上停', act: () => this.cut(false) }, { choice: true, text: '還能繼續播', act: () => this.cut(true) });
    },
    cut(right, done = () => this.still(right)) { lead('網路斷了，看播放會不會停', () => roll(AT.cut, () => wait(.8, done))); },
    cutAgain(right, done) { return () => { this.named = false; rewinding('網路斷了，看播放會不會停'); back(AT.busy, () => this.cut(right, done)); }; },
    still(right) {
      guide.replay = this.cutAgain(right);
      tell((right ? '對，' : '') + '下載在等網路，播放還能繼續', '它先播中間已經下載好的。要是都播完了網路還沒回來，才會跟著停。');
      free({ text: '這叫什麼？', act: () => this.terms() });
    },
    terms() {
      guide.replay = this.cutAgain(true, () => this.terms());
      this.named = true;
      tell('這樣的一條，叫執行緒（Thread）', '一個行程裡可以有好幾條，共用記憶體，做到哪裡各記各的。排隊等CPU的，通常就是一條一條的執行緒。');
      free(next('換你認認看'));
    }
  };

  const find = {
    name: '認認看', camera: 'open',
    enter() {
      this.turn = 0;
      this.found = true;
      if (guide.jump) { lay(AT.cut, { split: 1 }, [58, 40, 23]); this.turn = 2; this.right('down', this.shown); return; }
      lay(AT.cut, { split: 1, zoom: desk().zoom }, [58, 40, 23]);
      label([]);
      hold();
      watch('回到整張桌子');
      slide('zoom', 0, 1, () => wait(.5, () => this.ask()));
    },
    asks() {
      const a = no(kept()), x = no(gone());
      return [
        { is: 'app', ask: '哪一個是程式（Program）？', note: '播放器全部關掉，它也還在。直接點桌上的。', yes: '對，SSD裡的播放器是程式', why: '它只是放著，要打開才會執行。旁邊的影片是給它用的資料。' },
        { is: 'end' + gone(), ask: '哪一個行程（Process）已經結束了？', note: '一樣點桌上的。', yes: '對，' + x + '已經結束了', why: '它用的記憶體還回去了，只是在這裡留一個編號給你看。' },
        { is: 'down', ask: '哪一條執行緒（Thread）在等資料？', note: '看' + a + '的裡面。', yes: '對，下載在等網路', why: '在等的只有這一條，同一個行程裡的播放還在動。' }
      ];
    },
    what(id) {
      const n = no(Number(id.slice(-1)) || 0);
      return { app: '那是程式，放在SSD裡，還沒有執行', film: '那是資料，給程式拿來用的', down: '那是下載的執行緒，它在等網路', play: '那是播放的執行緒，它還在播', share: '那是兩條執行緒一起用的影片' }[id] || (id.startsWith('end') ? '那是' + n + '，已經結束了' : '那是' + n + '，還在執行的行程');
    },
    ask() {
      const item = this.asks()[this.turn];
      this.found = false;
      circle([]);
      const NAME = { app: 'SSD的播放器', film: 'SSD的影片', down: '下載', play: '播放', share: '中間的影片' };
      label(table.stage.open.touching().map(id => ({ at: '@' + id, text: NAME[id] || no(Number(id.slice(-1))) + (id.startsWith('end') ? '的位置' : ''), look: 'tip key', act: () => this.choose(id) })));
      tell(item.ask, item.note);
      free({ quiet: true, text: '直接看答案', act: () => this.choose(item.is, true) });
    },
    touch(id) { if (!this.found && !guide.busy) this.choose(id); },
    hover(id) { return lift(id, this.found ? [] : table.stage.open.touching()) },
    choose(id, shown) {
      const list = this.asks(), item = list[this.turn];
      lift(null, []);
      desk().spent = 0;
      if (id !== item.is) { playSound('tick'); tell(item.ask, this.what(id) + '。再點一次。'); free({ quiet: true, text: '直接看答案', act: () => this.choose(item.is, true) }); return; }
      playSound('drop');
      this.right(id, shown);
    },
    right(id, shown) {
      const list = this.asks(), item = list[this.turn];
      this.found = true;
      this.shown = shown;
      circle([id]);
      label(id.startsWith('end') ? [{ at: '@' + id, text: '已結束', look: 'over' }] : []);
      tell(shown ? item.yes.replace('對，', '') : item.yes, item.why);
      this.turn += 1;
      free(this.turn < list.length ? { text: '下一個', act: () => this.ask() } : next('看完了'));
    }
  };

  const whole = {
    name: '三樣東西', camera: 'open', same: true,
    enter() {
      lay(AT.cut, { split: 1 }, [58, 40, 23]);
      app.done.open = true;
      this.show(false);
    },
    show(more) {
      const word = (name, term) => () => (!more ? name : tight() ? term : name + ' ' + term);
      label([
        { at: '@app', text: word('程式', 'Program') }, ...filmTags(() => more, word('資料', 'Data')),
        { at: '@proc' + FRESH, text: word('行程', 'Process') },
        { at: '@down', text: word('執行緒', 'Thread'), look: 'pale' },
        { at: '@end' + gone(), text: '已結束', look: 'over' }
      ]);
      if (more) tell('這些東西的正式名稱', '行程的編號叫PID。排隊等CPU叫就緒（Ready），正在用CPU叫執行中（Running），等檔案或網路叫等待（Waiting）。');
      else tell('程式放著，行程在執行，執行緒分工做', '同一個程式可以有好幾個行程，一個行程裡可以有好幾條執行緒。它們都要用CPU，誰先用呢？');
      free({ quiet: true, text: '從頭再玩', act: () => toStep(0) }, { quiet: true, icon: 'book', open: more, text: more ? '收起專有名詞' : '對照專有名詞', act: () => { this.show(!more); $('#acts [aria-expanded]').focus({ preventScroll: true }); } }, { text: '第1站：誰先執行？', act: () => openStation('cpu') });
    }
  };

  return [first, second, third, turns, inside, find, whole];
}
