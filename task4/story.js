/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const FILM_NET = [1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0];
function streamStory() {
  const TOTAL = 10, SLOTS = 3, LATEST = 8;
  const film = start => simulateBuffer({ net: FILM_NET, total: TOTAL, slots: SLOTS, start: start });
  const best = film(1).end;
  const desk = () => table.stage.stream.state;
  const wait = (seconds, act) => later(calm() ? 0 : seconds, act);
  let guess = null;
  let mine = null;

  const scored = steps => steps.map((step, i) => {
    const before = steps[i - 1], cues = [];
    if (Number.isInteger(step.play)) cues.push([.05, 'lift']);
    if (step.play === 'wait' && !(before && before.play === 'wait')) cues.push([.1, 'stop']);
    if (step.link === 'full') cues.push([.3, 'stop']);
    if (step.got) cues.push([.97, step.over ? 'cover' : 'drop']);
    return Object.assign({ cues: cues }, step);
  });
  function lay(steps, at, more) {
    table.bring('stream');
    Object.assign(desk(), { ops: scored(steps), at: at, slots: SLOTS, total: TOTAL, net: FILM_NET, known: 0, seen: 0, seconds: 16, spots: [], pace: null }, more);
    for (const name of ['ruler', 'marks']) fade(name, more && more[name] === 0 ? 0 : 1);
    fade('duel', 0);
  }
  function fade(name, to, seconds = .5, done) {
    const state = desk();
    if (guide.jump) state[name] = to;
    if (state[name] === to) { if (done) done(); return; }
    glide(state[name], to, seconds, value => { state[name] = value; }, { done: done });
  }
  const long = end => { const to = end > 16 ? 20 : 16; if (desk().seconds !== to) fade('seconds', to, .6); };
  const pace = at => { const step = desk().ops[Math.floor(at + 1e-6)]; return step && step.play !== 'wait' && step.link !== 'cut' && step.link !== 'full' ? 1.35 : .8; };

  const doing = () => { const state = desk(), k = Math.floor(state.at + 1e-6), moving = state.at - k > 1e-4; return { step: moving ? state.ops[k] : null, last: state.ops[k - 1] || null, t: state.at - k }; };
  function saying() {
    const { step, last, t } = doing(), now = step || last;
    if (!now) return { net: '下載', tray: '暫存區是空的', screen: '還沒開始播' };
    const count = step ? (t > .95 ? step.count : step.count - (step.got && !step.over ? 1 : 0)) : last.count;
    const stuck = now.play === 'wait' || now.playing === 'wait';
    return {
      net: now.link === 'cut' ? '斷線了' : now.link === 'full' || now.blocked ? '沒有空格，下載在等' : now.link === 'rest' || !now.next && !step ? '全部下載好了' : step && step.got ? '下載第' + step.got + '段' : '下載',
      netHot: now.link === 'cut' || now.link === 'full' || Boolean(now.blocked),
      tray: count === 0 ? '暫存區是空的' : count === desk().slots ? count + '格都滿了' : '存了' + count + '段',
      screen: stuck ? '轉圈圈，在等第' + ((now.shown || 0) + 1) + '段' : now.play === 'save' || !now.shown ? '還沒開始播' : '播第' + now.shown + '段',
      screenHot: stuck
    };
  }
  const plain = () => desk().duel < .05;
  const tape = { at: '@tape', text: '播出來的順序', look: 'left tape', when: () => plain() && !desk().ops.slice(0, Math.ceil(desk().at)).some(step => step.play !== null) };
  const names = extra => label([
    { at: '@net', text: () => saying().net, when: () => plain() && !saying().netHot },
    { at: '@net', text: () => saying().net, look: 'hot', when: () => plain() && Boolean(saying().netHot) },
    { at: '@tray', text: () => saying().tray, when: () => plain() && !(extra && extra.some(item => item.at === '@tray' && item.when())) },
    { at: '@screen', text: () => saying().screen, when: () => plain() && !saying().screenHot },
    { at: '@screen', text: () => saying().screen, look: 'hot', when: () => plain() && Boolean(saying().screenHot) },
    ...(extra || [])
  ]);
  const skip = { quiet: true, text: '先跳過', act: () => toStep(beside(1)) };

  const opening = {
    name: '又轉圈圈', camera: 'screen', travel: 1.6,
    enter() {
      label([]);
      if (table.state.mat > 0) table.away();
      const show = at => app.scene.setFilm({ n: at < 1 ? 1 : 2, part: at < 1 ? at : Math.min(1, at - 1), load: Math.min(2, 1 + at), wait: at >= 2 });
      const ask = () => {
        guide.replay = () => play();
        tell('影片又在轉圈圈了', '猜猜看，電腦現在在做什麼？');
        const answer = value => () => { guess = value; toStep(guide.index + 1); };
        free({ choice: true, text: '壞掉了', act: answer('broken') }, { choice: true, text: '在等下一段', act: answer('wait') }, { quiet: true, text: '直接看答案', act: answer(null) });
      };
      const play = () => { hold(); watch('看一下這支影片'); show(0); glide(0, 2, 4, show, { delay: guide.jump ? 0 : 1, curve: steady, done: () => { show(2); wait(1.4, ask); } }); };
      if (guide.jump || calm()) { show(2); ask(); return; }
      play();
    }
  };

  const reveal = {
    name: '在等下一段', camera: 'flow', travel: 2.2, same: true,
    enter() {
      lay(film(1).steps, 3, { ruler: 0, marks: 0 });
      names();
      const done = () => {
        guide.replay = () => { hold(); watch('右邊要的那一段在哪裡？'); desk().at = 3; app.scene.wake(); wait(.8, run); };
        tell((guess === 'wait' ? '猜對了，' : '') + '這支影片沒有壞，它在等第3段', '左邊只管下載，右邊只管播放，兩個程式各做各的，中間只有這3格暫存區。它們怎麼知道什麼時候該等對方？');
        free(next('我來試試看'));
      };
      const run = () => rollTo(3.55, done, .5);
      if (guide.jump) { desk().at = 3.55; done(); return; }
      hold();
      watch('右邊要的那一段在哪裡？');
      wait(2.4, run);
    }
  };

  const hands = {
    name: '換你來等', camera: 'film',
    enter() {
      if (!guide.jump || !this.played) { this.begin(); return; }
      this.ops = this.played;
      this.goal = 'done';
      const steps = replayBuffer(this.ops, SLOTS, TOTAL).steps;
      lay(steps, steps.length, { net: [] });
      names([tape]);
      this.say();
    },
    begin() {
      this.ops = ['put', 'put'];
      this.goal = 'empty';
      guide.replay = null;
      lay(replayBuffer(this.ops, SLOTS, TOTAL).steps, 2, { net: [] });
      names([tape]);
      this.say();
    },
    walk() {
      const last = desk().ops[desk().ops.length - 1];
      if (this.goal === 'done') $('#acts .main').click();
      else this.press(this.goal === 'empty' ? (last.playing === 'wait' ? 'put' : 'get') : last.blocked ? 'get' : 'put');
    },
    say() {
      const last = desk().ops[desk().ops.length - 1];
      const put = { choice: true, text: '下載一段', act: () => this.press('put'), off: last.blocked }, get = { choice: true, text: '播放一段', act: () => this.press('get'), off: last.playing === 'wait' };
      if (this.goal === 'done') {
        tell('空了，播放要等。滿了，下載要等', '在等的那一邊什麼都不用做，另一邊做完，它就自己接下去。');
        free({ quiet: true, text: '再玩一次', act: () => this.begin() }, next('要是不等呢？'));
        return;
      }
      if (last.link === 'rest') { tell('10段都下載完了', '先停在這裡，再從頭來一次。'); free({ text: '再來一次', act: () => this.begin() }, skip); return; }
      if (last.playing === 'wait') tell('轉圈圈了，3格都是空的', '沒有東西可以播，播放只能停在這裡等。下載一段看看會怎樣。');
      else if (last.blocked) tell('滿了，下載拿著第' + last.next + '段在等', '再放就要蓋掉還沒播的。播放一段看看會怎樣。');
      else if (this.goal === 'empty') tell('先讓影片轉圈圈', '下載一次放一段進去，播放一次拿走一段。');
      else tell('換成讓下載停下來', '想辦法讓下載沒有地方可以放。');
      free(put, get, skip);
    },
    press(op) {
      if (guide.busy) return;
      const focus = op === 'put' ? 0 : 1;
      this.ops.push(op);
      const steps = replayBuffer(this.ops, SLOTS, TOTAL).steps, was = desk().ops[desk().ops.length - 1];
      desk().ops = scored(steps);
      guide.busy = true;
      guide.replay = null;
      for (const button of all('#acts button')) button.disabled = true;
      paintAgain();
      rollTo(steps.length, () => {
        const last = steps[steps.length - 1];
        if (this.goal === 'empty' && was.playing === 'wait' && last.play !== 'wait') this.goal = 'full';
        else if (this.goal === 'full' && was.blocked && !last.blocked) { this.goal = 'done'; this.played = this.ops.slice(); }
        this.say();
        const button = all('#acts .choice')[focus];
        if (button && !button.disabled) button.focus({ preventScroll: true });
      }, 1.7);
    }
  };

  const forced = {
    name: '不等會怎樣', camera: 'film',
    enter() {
      const steps = () => replayBuffer(['put', 'put', 'put', 'force', 'get', 'get', 'get'], SLOTS, TOTAL).steps;
      names([tape, { at: '@slot0', text: '第1段被蓋掉了', look: 'hot', when: () => plain() && desk().at >= 4 && desk().at < 4.05 }]);
      const done = () => {
        guide.replay = () => { rewinding('第1段到哪裡去了？'); rollTo(3, () => wait(.5, go)); };
        tell('播出來變成4、2、3，第1段不見了', '所以等一下不是電腦偷懶。該等的時候不等，影片不會比較快，只會亂掉。');
        free(next('真的下載一次看看'));
      };
      const go = () => { hold(); watch('第1段到哪裡去了？'); rollTo(4, () => wait(2, () => rollTo(7, () => wait(.7, done), .8)), .8); };
      if (guide.jump) { lay(steps(), 7, { net: [] }); done(); return; }
      lay(steps(), 3, { net: [] });
      guide.replay = null;
      tell('如果滿了還是硬放呢？', '3格都還沒播，第4段又來了。');
      free({ text: '把第4段硬放進去', act: go });
    }
  };

  const first = {
    name: '按下去就播', camera: 'film',
    enter() {
      names();
      const run = film(1);
      const done = () => {
        guide.replay = () => { rewinding('哪裡會轉圈圈？'); rollTo(0, () => wait(.4, go)); };
        long(run.end);
        tell('轉圈' + run.stalls + '次，一共等了' + run.waited + '秒，第' + run.end + '秒播完', '下面一格是1秒。兩次都是斷線以後，先存的不夠播。');
        free(next('換我決定什麼時候播'));
      };
      const go = () => { hold(); watch('哪裡會轉圈圈？'); rollTo(run.end, () => wait(.6, done), 1); };
      if (guide.jump) { lay(run.steps, run.end, { pace: pace }); done(); return; }
      lay(run.steps, 0, { pace: pace });
      tell('真的播一次，不過網路中間會斷線', '影片一共10段，1秒播1段，網路通的時候1秒下載1段。先試試看按下去就播。');
      free({ text: '按下去就播', act: go });
    }
  };

  const choose = {
    name: '什麼時候播', camera: 'film', live: false,
    enter() {
      names();
      if (guide.jump && mine) { const run = film(mine); this.going = true; lay(run.steps, run.end, { known: 20, pace: pace, seconds: run.end > 16 ? 20 : 16 }); this.finish(run); return; }
      this.begin();
    },
    begin() {
      guide.replay = null;
      this.saved = 0;
      this.going = false;
      lay(simulateBuffer({ net: FILM_NET, total: TOTAL, slots: SLOTS, start: 20 }).steps, 0, { known: 20 });
      if (this.live) { this.clock(); return; }
      tell('同一段網路再來一次，先存幾秒再播？', '目標：從頭到尾不轉圈，而且一樣第' + best + '秒播完。底下已經標出哪幾秒會斷線。');
      free({ choice: true, text: '先等1秒', act: () => this.more() }, calm() ? null : { quiet: true, text: '改成時間自己走', act: () => { this.live = true; this.begin(); } });
    },
    walk() {
      if (this.going) $('#acts .main').click();
      else if (this.saved < 4) this.more();
      else this.start();
    },
    more() {
      this.saved++;
      hold();
      watch('這1秒有沒有下載到？');
      rollTo(this.saved, () => this.ask(), 1.2);
    },
    ask() {
      const steps = desk().ops.slice(0, this.saved), last = steps[steps.length - 1], cut = steps.filter(step => step.link === 'cut').length, lost = steps.filter(step => step.link === 'full').length;
      const why = last.link === 'cut' ? '第' + last.second + '秒斷線，沒有下載到。' : last.link === 'full' ? '第' + last.second + '秒網路是通的，可是3格都滿了，沒有地方放，這1秒浪費掉了。' : last.count === SLOTS ? '3格都滿了。' + (cut ? '花了' + this.saved + '秒，因為有' + cut + '秒斷線。' : '') : '還有' + (SLOTS - last.count) + '個空格。';
      tell('過了' + this.saved + '秒，存了' + last.count + '段', why + (lost > 1 ? '已經浪費' + lost + '秒。' : ''));
      const start = { choice: true, text: '現在開始播', act: () => this.start() };
      if (this.saved >= LATEST) free(start); else free({ choice: true, text: '再等1秒', act: () => this.more() }, start);
    },
    clock() {
      hold();
      watch('覺得可以了就按');
      offer({ text: '現在開始播', act: () => this.start() }, { quiet: true, text: '改成一秒一秒', act: () => { this.live = false; this.begin(); } });
      rollTo(LATEST, () => { this.saved = LATEST; this.start(); }, .9);
    },
    start() {
      if (this.going) return;
      this.going = true;
      this.saved = mine = clamp(Math.ceil(desk().at - 1e-6), 1, LATEST);
      const run = film(mine);
      desk().ops = scored(run.steps);
      desk().pace = pace;
      this.play(run);
    },
    play(run) {
      hold();
      watch('會不會轉圈圈？');
      long(run.end);
      rollTo(run.end, () => wait(.6, () => this.finish(run)), 1);
    },
    finish(run) {
      const why = explainBuffer(run), again = { text: '再試一次', act: () => this.begin() }, more = next('存3秒、4秒、5秒差在哪裡？');
      guide.replay = () => { rewinding('會不會轉圈圈？'); rollTo(mine, () => wait(.4, () => this.play(run))); };
      if (run.stalls === 0 && run.end === best) {
        tell('一次都沒有轉圈，第' + run.end + '秒播完', '先存' + mine + '秒，剛好存滿3段。是算好的，還是猜中的？');
        free(Object.assign(again, { quiet: true }), more);
        return;
      }
      if (why.lost.length) tell('等久一點，反而又轉圈了', '第' + why.lost[0] + '秒網路是通的，可是3格都滿了，沒有地方放。最後第' + run.end + '秒才播完。');
      else tell('轉圈' + run.stalls + '次，一共等了' + run.waited + '秒', '先存' + mine + '秒，只存到' + run.steps[mine - 1].count + '段，後面斷線的時候不夠播。');
      free(again, Object.assign(more, { quiet: true }));
    }
  };

  const compare = {
    name: '差在哪裡', camera: 'film', same: true, pick: 3,
    enter() {
      if (!guide.jump) this.pick = 3;
      names([
        { at: '@sec4', text: '這1秒本來可以多下載1段', look: 'hot', when: () => plain() && this.pick === 5 && this.told },
        { at: '@sec14', text: '少了那1段，這裡又轉圈', when: () => plain() && !narrow() && this.pick === 5 && this.told === 2 }
      ]);
      const run = film(this.pick);
      lay(run.steps, 0, { known: 20, seen: run.end, seconds: run.end > 16 ? 20 : 16 });
      this.show(this.pick, guide.jump);
    },
    tabs() {
      return [3, 4, 5].map(seconds => ({ choice: true, text: '先存' + seconds + '秒', on: seconds === this.pick, act: () => this.show(seconds) }));
    },
    show(seconds, quick) {
      const run = film(seconds), why = explainBuffer(run);
      this.pick = seconds;
      this.told = 0;
      Object.assign(desk(), { ops: scored(run.steps), known: 20, seen: run.end, spots: [], pace: null });
      long(run.end);
      const texts = {
        3: ['先存3秒：差1段', '第' + why.stall + '秒要播第' + why.missing + '段，可是它這1秒才下載好，只能等。'],
        4: ['先存4秒：剛好接上', '前4秒斷線1秒，所以只下載到3段，剛好放滿。第12秒播第8段的時候，第9段也下載好了。'],
        5: ['先存5秒：有1秒白白浪費掉', '第5秒滿了，沒有地方放。第10段本來第13秒會下載好，變成第15秒才好，又要轉圈，也晚2秒播完。']
      };
      const moment = seconds === 5 ? 4 : 11;
      const finish = () => {
        guide.replay = () => this.show(seconds);
        desk().spots = seconds === 5 ? [4, why.stall - 1] : [moment];
        this.told = 2;
        tell(...texts[seconds]);
        free(...this.tabs(), next('等待跑去哪裡了？'));
      };
      if (quick || calm()) { desk().at = (seconds === 5 ? why.stall - 1 : moment) + .62; finish(); return; }
      hold();
      desk().spots = [moment];
      desk().at = moment;
      watch(seconds === 5 ? '第5秒，下載在做什麼？' : '第12秒，有沒有東西可以播？');
      wait(.9, () => rollTo(moment + .62, () => {
        if (seconds !== 5) { wait(.9, finish); return; }
        this.told = 1;
        app.scene.wake();
        wait(2.4, () => { desk().spots = [4, why.stall - 1]; desk().at = why.stall - 1; this.told = 2; watch('少下載那1段，後來怎麼了？'); rollTo(why.stall - .38, () => wait(1.6, finish), .5); });
      }, .5));
    },
    touch(id) {
      if (guide.busy || !id || !id.startsWith('sec')) return;
      const second = Number(id.slice(3));
      desk().spots = [second];
      this.told = 0;
      hold();
      watch('第' + (second + 1) + '秒');
      desk().at = second;
      rollTo(second + 1, () => {
        const step = desk().ops[second];
        tell('先存' + this.pick + '秒，第' + (second + 1) + '秒：' + (step.play === 'save' ? '還在先存' : step.play === 'wait' ? '在轉圈' : '播第' + step.play + '段'), step.link === 'down' ? '同時下載第' + step.got + '段，暫存區現在有' + step.count + '段。' : step.link === 'cut' ? '網路斷了，沒有下載。' : step.link === 'full' ? '網路是通的，可是沒有空格。' : '10段都下載好了。');
        free(...this.tabs(), next('等待跑去哪裡了？'));
      }, .8);
    },
    hover(id) { return !guide.busy && Boolean(id) && id.startsWith('sec'); }
  };

  const moved = {
    name: '等待去哪了', camera: 'film',
    enter() {
      const runs = [film(1), film(4)], waits = runs.map(run => run.steps.map((step, i) => [step.play, i]).filter(item => !Number.isInteger(item[0])).map(item => item[1]));
      const from = runs[1].steps.map((step, i) => (Number.isInteger(step.play) ? runs[0].steps.findIndex(other => other.play === step.play) : waits[0][waits[1].indexOf(i)]));
      const ready = () => desk().duel > .9;
      const rows = more => { Object.assign(desk(), { rows: [{ steps: runs[0].steps, at: 99 }, { steps: runs[1].steps, at: 99, from: from }], spots: [] }, more); };
      label([
        { at: '@row0', text: '按下去就播：先存1秒，轉圈3秒', look: 'head start', when: ready },
        { at: '@row1', text: () => (desk().morph > .98 ? '先存4秒，沒有轉圈' : '把等待搬到最前面'), look: 'head start', when: () => ready() && desk().morph > .3 },
        { at: '@tail0,13', text: '第14秒播完', look: 'hot side beside', when: () => ready() && desk().morph > .98 },
        { at: '@tail1,13', text: '第14秒播完', look: 'hot side beside', when: () => ready() && desk().morph > .98 }
      ]);
      const done = () => {
        app.done.stream = true;
        guide.replay = () => { hold(); watch('4塊等待會跑到哪裡？'); desk().morph = 0; app.scene.wake(); wait(.8, go); };
        tell('兩種都等了4秒，也都在第14秒播完', '等待沒有消失，只是搬到最前面。這一題多早能播完，看的是網路。');
        free({ quiet: true, text: '從頭再玩', act: () => { guess = mine = null; choose.live = false; toStep(0); } }, { text: '回首頁', act: goHome });
      };
      const go = () => { hold(); watch('4塊等待會跑到哪裡？'); glide(0, 1, 3.4, value => { desk().morph = value; }, { curve: steady, done: () => wait(.8, done) }); };
      if (guide.jump) { lay(runs[1].steps, runs[1].end, { known: 20 }); rows({ morph: 1 }); desk().duel = 1; done(); return; }
      lay(runs[1].steps, runs[1].end, { known: 20 });
      rows({ morph: 0 });
      fade('duel', 1, .7);
      guide.replay = null;
      tell('按下去就播，一共等了幾秒？', '開頭先存1秒，中間轉圈3秒，加起來是4秒。');
      free({ text: '把等待都搬到最前面', act: go });
    }
  };

  return [opening, reveal, hands, forced, first, choose, compare, moved];
}
