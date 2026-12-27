/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const FILM_NET = [1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0];
const LONG_CUT = [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1];
const SLOW_NET = [1, 0];
function streamStory() {
  const TOTAL = 10, SLOTS = 3;
  const play = (net, slots, start) => simulateBuffer({ net: net, total: TOTAL, slots: slots, start: start });
  const film = start => play(FILM_NET, SLOTS, start);
  const best = film(1).end;
  const desk = () => table.stage.stream.state;
  const wait = (seconds, act) => later(calm() ? 0 : seconds, act);
  let guess = null;
  let mine = null;
  let far = { slots: 3, start: null, solved: null };

  const scored = steps => steps.map((step, i) => {
    const before = steps[i - 1], cues = [];
    if (step.kind === 'take') cues.push([.08, 'lift'], [.9, 'drop']);
    if (step.kind === 'give') cues.push([.4, 'flip'], [.92, 'drop']);
    if (step.kind === 'wait') cues.push([.3, 'stop']);
    if (Number.isInteger(step.play)) cues.push([.05, 'lift']);
    if (step.play === 'wait' && !(before && before.play === 'wait')) cues.push([.1, 'stop']);
    if (step.link === 'full') cues.push([.3, 'stop']);
    if (step.got) cues.push([.97, step.over ? 'cover' : 'drop']);
    return Object.assign({ cues: cues }, step);
  });
  function lay(steps, at, more) {
    table.bring('stream');
    Object.assign(desk(), { ops: scored(steps), at: at, slots: SLOTS, total: TOTAL, net: FILM_NET, known: 0, seen: 0, seconds: 16, spots: [], peek: -1, pace: null }, more);
    for (const name of ['ruler', 'marks']) fade(name, more && more[name] === 0 ? 0 : 1);
    for (const name of ['duel', 'cards']) if (!(more && more[name])) fade(name, 0); else desk()[name] = 1;
  }
  function fade(name, to, seconds = .5, done) {
    const state = desk();
    if (guide.jump) state[name] = to;
    if (state[name] === to) { if (done) done(); return; }
    glide(state[name], to, seconds, value => { state[name] = value; }, { done: done });
  }
  const long = end => { const to = end > 16 ? 20 : 16; if (desk().seconds !== to) fade('seconds', to, .6); };
  const pace = at => { const step = desk().ops[Math.floor(at + 1e-6)]; return step && step.play !== 'wait' && step.link !== 'cut' && step.link !== 'full' ? 1.6 : .85; };

  const doing = () => { const state = desk(), k = Math.floor(state.at + 1e-6), moving = state.at - k > 1e-4; return { step: moving ? state.ops[k] : null, last: state.ops[k - 1] || null, t: state.at - k }; };
  const isStuck = now => now.play === 'wait' || now.playing === 'wait';
  const isFull = now => now.link === 'full' || Boolean(now.blocked);
  function saying() {
    const { step, last, t } = doing(), now = step || last;
    if (!now) return { net: '下載', tray: '暫存區是空的', screen: '還沒開始播' };
    const count = step ? (t > .95 ? step.count : step.count - (step.got && !step.over ? 1 : 0)) : last.count;
    const stuck = isStuck(now), full = isFull(now), tokens = Boolean(now.cards);
    return {
      net: now.link === 'cut' ? '斷線了' : full ? (tokens ? '沒有空位牌，下載在等' : '沒有空位，下載在等') : now.link === 'rest' || !now.next && !step ? '全部下載好了' : step && step.got ? '下載第' + step.got + '段' : '下載',
      netHot: now.link === 'cut' || full,
      tray: count === 0 ? '暫存區是空的' : count === desk().slots ? count + '個位子都滿了' : '存了' + count + '段',
      screen: stuck ? '轉圈圈，等第' + ((now.shown || 0) + 1) + '段' : now.play === 'save' || !now.shown ? '還沒開始播' : now.shown === desk().total && !step ? '播完了' : '播第' + now.shown + '段',
      screenHot: stuck
    };
  }
  const plain = () => desk().duel < .05;
  function pointing(name, waits) {
    if (!plain() || desk().marks < .5 || desk().slots > 3) return false;
    const { step, last, t } = doing(), now = step || last;
    if (!now) return !waits;
    if (name === 'put') {
      if (now.next === null && !(step && step.got && t < .95)) return false;
      return isFull(now) === waits;
    }
    if (now.shown === desk().total && !(step && t < .4)) return false;
    return isStuck(now) === waits;
  }
  const stored = () => { const { step, last, t } = doing(); return step && t > .4 ? step.count - (step.got && !step.over && t < .95 ? 1 : 0) : last ? last.count : 0; };
  const tape = { at: '@tape', text: '播出來的順序', look: 'left tape', when: () => plain() && !desk().ops.slice(0, Math.ceil(desk().at)).some(step => step.play !== null) };
  const names = extra => { const alone = () => Boolean(extra) && extra.some(item => item.alone && item.when()); label([
    { at: '@net', text: () => saying().net, when: () => plain() && !saying().netHot },
    { at: '@net', text: () => saying().net, look: 'hot', when: () => plain() && Boolean(saying().netHot) },
    { at: '@tray', text: () => saying().tray, look: 'over', when: () => plain() && !(extra && extra.some(item => item.at === '@tray' && item.when())) },
    { at: '@screen', text: () => saying().screen, when: () => plain() && !saying().screenHot },
    { at: '@screen', text: () => saying().screen, look: 'hot', when: () => plain() && Boolean(saying().screenHot) },
    { at: '@put', text: () => (stored() === desk().slots ? '等空位' : '下一個放'), look: 'aim put', when: () => pointing('put', false) && !alone() },
    { at: '@put', text: '等空位', look: 'aim put hot', when: () => pointing('put', true) && !alone() },
    { at: '@take', text: () => (stored() === 0 ? '等片段' : '下一個播'), look: 'aim take', when: () => pointing('take', false) },
    { at: '@take', text: '等片段', look: 'aim take hot', when: () => pointing('take', true) },
    ...(extra || [])
  ]); };
  const skip = { quiet: true, text: '先跳過', act: () => toStep(beside(1)) };

  function moment(second) {
    const step = desk().ops[second], slots = desk().slots;
    const screen = step.play === 'save' ? '還沒開始播，先存著' : step.play === 'wait' ? '在轉圈，等第' + (step.shown + 1) + '段' : '播第' + step.play + '段';
    const net = step.link === 'down' ? '下載第' + step.got + '段' : step.link === 'cut' ? '網路斷了，沒有下載' : step.link === 'full' ? '網路是通的，可是' + slots + '個位子都滿了，沒地方放' : TOTAL + '段都下載好了';
    return ['第' + (second + 1) + '秒：' + screen, net + '，暫存區' + (step.count ? '有' + step.count + '段' : '是空的') + '。'];
  }
  const TIP = '點下面任一秒，看看當時發生了什麼';
  const readable = {
    canRead() { return !guide.busy && plain() && desk().ruler > .5 && desk().net.length > 0 && Boolean(this.tail); },
    reader() {
      const said = () => moment(desk().peek);
      const move = by => { const now = desk().spots.length === 1 ? desk().spots[0] : -1; this.look(clamp(now < 0 ? 0 : now + by, 0, desk().ops.length - 1)); };
      return [
        { at: '@ruler', text: TIP, look: 'start tip', when: () => this.canRead() && desk().peek < 0, act: () => move(1), props: { role: 'slider', 'aria-label': TIP + '，左右鍵換一秒', 'aria-valuemin': 1, onkeydown: event => { const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key]; if (!by || !this.canRead()) return; event.preventDefault(); event.stopPropagation(); move(by); } } },
        { at: () => '@sec' + Math.max(0, desk().peek), text: () => (desk().peek < 0 ? '' : said()[0] + '，' + said()[1].slice(0, -1)), look: 'read', when: () => this.canRead() && desk().peek >= 0 }
      ];
    },
    look(second) {
      if (!this.canRead()) return;
      this.told = 0;
      tapped = true;
      Object.assign(desk(), { spots: [second], peek: -1, seen: desk().ops.length });
      const talk = $('#talk');
      talk.style.minHeight = Math.max(talk.offsetHeight, parseFloat(talk.style.minHeight) || 0) + 'px';
      glide(second + .3, second + 1, .7, value => { desk().at = value; });
      tell(...moment(second));
      const tip = $('.plate.tip');
      if (tip) { tip.setAttribute('aria-valuemax', desk().ops.length); tip.setAttribute('aria-valuenow', second + 1); tip.setAttribute('aria-valuetext', moment(second).join('，')); }
    },
    unread() { this.tail = null; Object.assign(desk(), { seen: 0, spots: [], peek: -1 }); },
    touch(id) { if (id && id.startsWith('sec')) this.look(Number(id.slice(3))); },
    hover(id) {
      const on = this.canRead() && Boolean(id) && id.startsWith('sec'), second = on ? Number(id.slice(3)) : -1;
      if (desk().peek !== second) { desk().peek = second; app.scene.wake(); }
      return on;
    }
  };
  let tapped = false;
  const hinted = note => note + (narrow() && !tapped ? '點尺上任一秒，可以看當時發生了什麼。' : '');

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
        tell((guess === 'wait' ? '猜對了，' : '') + '這支影片沒有壞，它在等第3段', '左邊只管下載，右邊只管播放，兩個程式各做各的，中間的暫存區只有3個位子。它們怎麼知道什麼時候該等對方？');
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
      this.seen = { empty: true, full: true };
      const steps = replayBuffer(this.ops, SLOTS, TOTAL).steps;
      lay(steps, steps.length, { net: [] });
      names([tape]);
      this.say();
    },
    begin(seen) {
      this.ops = ['put', 'put'];
      this.seen = seen || { empty: false, full: false };
      this.wrong = 0;
      guide.replay = null;
      lay(replayBuffer(this.ops, SLOTS, TOTAL).steps, 2, { net: [] });
      names([tape]);
      this.say();
    },
    goal() { return !this.seen.empty ? 'empty' : !this.seen.full ? 'full' : 'done'; },
    walk() {
      const last = desk().ops[desk().ops.length - 1], goal = this.goal();
      if (goal === 'done') $('#acts .main').click();
      else this.press(goal === 'empty' ? (last.playing === 'wait' ? 'put' : 'get') : last.blocked ? 'get' : 'put');
    },
    say() {
      const last = desk().ops[desk().ops.length - 1], goal = this.goal();
      const put = { choice: true, text: '下載一段', act: () => this.press('put'), off: last.blocked || last.loaded }, get = { choice: true, text: '播放一段', act: () => this.press('get'), off: last.playing === 'wait' };
      if (goal === 'done') {
        tell('空了，播放要等。滿了，下載要等', '在等的那一邊什麼都不用做，另一邊做完，它就自己接下去。');
        free({ quiet: true, text: '再玩一次', act: () => this.begin() }, next('要是不等呢？'));
        return;
      }
      if (last.loaded) {
        const again = { text: '再來一次', act: () => this.begin(this.seen) }, way = goal === 'empty' ? '這次先一直播放，不要下載，看看會怎樣。' : '這次先一直下載，不要播放，看看會怎樣。';
        if (last.ended) { tell('10段都播完了，' + (goal === 'empty' ? '沒有轉圈圈' : '下載沒有停下來過'), way); free(again, skip); return; }
        tell('10段都下載好了，還有' + last.count + '段沒播', '後面不會再等了，可以把它播完，或是重來一次。' + way);
        free(again, get, skip);
        return;
      }
      if (last.playing === 'wait') tell('轉圈圈了，3個位子都是空的', '沒有下一段可以播，播放只能等。下載一段看看會怎樣。');
      else if (last.blocked) tell('3個位子都滿了，第' + last.next + '段沒地方放', '下載只能等。播放一段看看會怎樣。');
      else if (goal === 'empty') tell('先讓影片轉圈圈', this.wrong < 3 ? '下載一次放一段進去，播放一次拿走一段。' : this.wrong < 6 ? '暫存區還有' + last.count + '段，影片就還有東西可以播。' : '先不要下載，一直按「播放一段」。');
      else tell('換成讓下載停下來', this.wrong < 3 ? '想辦法讓下載沒有地方可以放。' : this.wrong < 6 ? '現在還有' + (SLOTS - last.count) + '個空位，下載就還放得進去。' : '先不要播放，一直按「下載一段」。');
      free(put, get, skip);
    },
    press(op) {
      if (guide.busy) return;
      const focus = op === 'put' ? 0 : 1, goal = this.goal(), old = desk().ops.length;
      this.ops.push(op);
      const steps = replayBuffer(this.ops, SLOTS, TOTAL).steps, was = desk().ops[old - 1], last = steps[steps.length - 1];
      if (last.playing === 'wait' || last.blocked) this.wrong = 0;
      else if (op === (goal === 'empty' ? 'put' : 'get')) this.wrong++;
      desk().ops = scored(steps);
      guide.busy = true;
      guide.replay = null;
      for (const button of all('#acts button')) button.disabled = true;
      paintAgain();
      rollTo(steps.length, () => {
        if (was.playing === 'wait' && last.playing !== 'wait') this.seen.empty = true;
        if (was.blocked && !last.blocked) this.seen.full = true;
        if (this.goal() !== goal) this.wrong = 0;
        if (this.goal() === 'done') this.played = this.ops.slice();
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
      names([tape, { at: '@slot0', text: '第1段被蓋掉了', look: 'hot', alone: true, when: () => plain() && desk().at >= 4 && desk().at < 4.05 }]);
      const done = () => {
        guide.replay = () => { rewinding('第1段到哪裡去了？'); rollTo(3, () => wait(.5, go)); };
        tell('第1段不見了，這次播出來是4、2、3', '第4段還沒地方放，就把第1段蓋掉了。等播放器拿走一段，才有空位放新的。');
        free(next('真的下載一次看看'));
      };
      const go = () => { hold(); watch('第1段到哪裡去了？'); rollTo(4, () => wait(2, () => rollTo(7, () => wait(.7, done), .8)), .8); };
      if (guide.jump) { lay(steps(), 7, { net: [] }); done(); return; }
      lay(steps(), 3, { net: [] });
      guide.replay = null;
      tell('如果滿了還是硬放呢？', '3個位子都還沒播，第4段又來了。');
      free({ text: '把第4段硬放進去', act: go });
    }
  };

  const first = Object.assign({
    name: '按下去就播', camera: 'film',
    enter() {
      this.tail = null;
      names(this.reader());
      const run = film(1);
      const done = () => {
        guide.replay = () => { this.unread(); rewinding('哪裡會轉圈圈？'); rollTo(0, () => wait(.4, go)); };
        long(run.end);
        this.tail = true;
        tell('途中轉圈' + run.stalls + '次，等了' + run.waited + '秒，第' + run.end + '秒播完', hinted('尺上一格是1秒，連續等2秒算轉圈1次。兩次都是斷線以後，先存的不夠播。'));
        free(next('換我決定什麼時候播'));
      };
      const go = () => { hold(); watch('哪裡會轉圈圈？'); rollTo(run.end, () => wait(.6, done), 1); };
      if (guide.jump) { lay(run.steps, run.end, { pace: pace }); done(); return; }
      lay(run.steps, 0, { pace: pace });
      tell('真的播一次，不過網路中間會斷線', '影片一共10段，1秒播1段，網路通的時候1秒下載1段。先試試看按下去就播。');
      free({ text: '按下去就播', act: go });
    }
  }, readable);

  const waiting = plan => Object.assign({
    run(start) { return play(plan.net, plan.slots(), start); },
    begin() {
      guide.replay = null;
      this.tail = null;
      this.saved = 0;
      this.going = false;
      names(this.reader());
      lay(simulateBuffer({ net: plan.net, total: TOTAL, slots: plan.slots(), start: 20 }).steps, 0, { net: plan.net, slots: plan.slots(), known: 20 });
      if (this.live) { this.clock(); return; }
      tell(...plan.intro());
      free({ choice: true, text: '先等1秒', act: () => this.more(1) }, plan.leap ? { choice: true, text: '先等' + plan.leap + '秒', act: () => this.more(plan.leap) } : null, calm() || !plan.clock ? null : { quiet: true, text: '改成時間自己走', act: () => { this.live = true; this.begin(); } });
    },
    more(by) {
      this.saved = Math.min(plan.latest, this.saved + by);
      hold();
      watch(by > 1 ? '這幾秒有沒有下載到？' : '這1秒有沒有下載到？');
      rollTo(this.saved, () => this.ask(), by > 1 ? 1.8 : 1.2);
    },
    ask() {
      const slots = plan.slots(), steps = desk().ops.slice(0, this.saved), last = steps[steps.length - 1], cut = steps.filter(step => step.link === 'cut').length, lost = steps.filter(step => step.link === 'full').length;
      const why = last.link === 'cut' ? '第' + last.second + '秒斷線，沒有下載到。' : last.link === 'full' ? '第' + last.second + '秒網路是通的，可是' + slots + '個位子都滿了，沒有地方放，這1秒浪費掉了。' : last.count === slots ? slots + '個位子都滿了。' + (cut ? '花了' + this.saved + '秒，因為有' + cut + '秒斷線。' : '') : '還有' + (slots - last.count) + '個空位。';
      tell('過了' + this.saved + '秒，存了' + last.count + '段', why + (lost > 1 ? '已經浪費' + lost + '秒。' : ''));
      const start = { choice: true, text: '現在開始播', act: () => this.start() };
      if (this.saved >= plan.latest) { free(start); return; }
      free({ choice: true, text: '再等1秒', act: () => this.more(1) }, plan.leap && this.saved + plan.leap <= plan.latest ? { choice: true, text: '再等' + plan.leap + '秒', act: () => this.more(plan.leap) } : null, start);
    },
    clock() {
      hold();
      watch('覺得可以了就按');
      offer({ text: '現在開始播', act: () => this.start() }, { quiet: true, text: '改成一秒一秒', act: () => { this.live = false; this.begin(); } });
      rollTo(plan.latest, () => { this.saved = plan.latest; this.start(); }, .9);
    },
    start() {
      if (this.going) return;
      this.going = true;
      this.saved = clamp(Math.ceil(desk().at - 1e-6), 1, plan.latest);
      plan.chose(this.saved);
      const run = this.run(this.saved);
      desk().ops = scored(run.steps);
      desk().pace = pace;
      this.play(run);
    },
    play(run) {
      hold();
      this.unread();
      watch('會不會轉圈圈？');
      long(run.end);
      rollTo(run.end, () => wait(.6, () => this.finish(run)), 1);
    },
    show(run) {
      const why = explainBuffer(run), start = run.steps.findIndex(step => step.play !== 'save');
      this.tail = true;
      desk().spots = run.stalls && why.lost.length ? [why.lost[0] - 1, why.stall - 1] : [];
      guide.replay = () => { this.unread(); rewinding('會不會轉圈圈？'); rollTo(start, () => wait(.4, () => this.play(run))); };
      return why;
    }
  }, readable);

  const choose = Object.assign(waiting({
    net: FILM_NET, latest: 8, clock: true, slots: () => SLOTS, chose: seconds => { mine = seconds; },
    intro: () => ['同一段網路再來一次，先存幾秒再播？', '目標：從頭到尾不轉圈，而且一樣第' + best + '秒播完。尺上已經標出哪幾秒會斷線。']
  }), {
    name: '什麼時候播', camera: 'film', live: false,
    enter() {
      if (!guide.jump || !mine) { this.begin(); return; }
      const run = film(mine);
      this.going = true;
      names(this.reader());
      lay(run.steps, run.end, { known: 20, pace: pace, seconds: run.end > 16 ? 20 : 16 });
      this.finish(run);
    },
    walk() {
      if (this.going) $('#acts .main').click();
      else if (this.saved < 4) this.more(1);
      else this.start();
    },
    finish(run) {
      const why = this.show(run), again = { text: '再試一次', act: () => this.begin() }, more = next('存3秒、4秒、5秒差在哪裡？');
      if (run.stalls === 0 && run.end === best) {
        tell('途中一次都沒有轉圈，第' + run.end + '秒播完', '先存' + mine + '秒，剛好存滿3段。是算好的，還是猜中的？');
        free(Object.assign(again, { quiet: true }), more);
        return;
      }
      if (why.lost.length) tell('等久一點，反而又轉圈了', '第' + why.lost[0] + '秒網路是通的，可是3個位子都滿了，沒有地方放。最後第' + run.end + '秒才播完。');
      else tell('途中轉圈' + run.stalls + '次，等了' + run.waited + '秒', '先存' + mine + '秒，只存到' + run.steps[mine - 1].count + '段，後面斷線的時候不夠播。');
      free(again, Object.assign(more, { quiet: true }));
    }
  });

  const compare = Object.assign({}, readable, {
    name: '差在哪裡', camera: 'film', same: true, pick: 3,
    enter() {
      if (!guide.jump) this.pick = 3;
      names([
        { at: '@sec4', text: '這1秒本來可以多下載1段', look: 'hot', when: () => plain() && this.pick === 5 && (this.told === 1 || (this.told === 2 && !narrow())) },
        { at: '@sec14', text: '少了那1段，這裡又轉圈', when: () => plain() && !narrow() && this.pick === 5 && this.told === 2 },
        ...this.reader()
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
      this.tail = null;
      Object.assign(desk(), { ops: scored(run.steps), known: 20, seen: run.end, spots: [], peek: -1, pace: null });
      long(run.end);
      const texts = {
        3: ['先存3秒：差1段', '第' + why.stall + '秒要播第' + why.missing + '段，可是它這1秒才下載好，只能等。'],
        4: ['先存4秒：剛好接上', '第3秒斷線，所以4秒只下載到3段，剛好放滿。第12秒播第8段的時候，第9段也下載好了。'],
        5: ['先存5秒：有1秒白白浪費掉', '第5秒滿了，沒地方放。第10段本來第13秒會下載好，變成第15秒，所以又轉圈，第16秒才播完。']
      };
      const moment = seconds === 5 ? 4 : 11;
      const finish = () => {
        guide.replay = () => this.show(seconds);
        desk().spots = seconds === 5 ? [4, why.stall - 1] : [moment];
        this.told = 2;
        this.tail = true;
        tell(texts[seconds][0], hinted(texts[seconds][1]));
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
    }
  });

  const moved = {
    name: '等待去哪了', camera: 'film',
    enter() {
      const runs = [film(1), film(4)], waits = runs.map(run => run.steps.map((step, i) => [step.play, i]).filter(item => !Number.isInteger(item[0])).map(item => item[1]));
      const from = runs[1].steps.map((step, i) => (Number.isInteger(step.play) ? runs[0].steps.findIndex(other => other.play === step.play) : waits[0][waits[1].indexOf(i)]));
      const ready = () => desk().duel > .9;
      const rows = more => { Object.assign(desk(), { rows: [{ steps: runs[0].steps, at: 99 }, { steps: runs[1].steps, at: 99, from: from }], spots: [] }, more); };
      label([
        { at: '@row0', text: '按下去就播：先等1秒，途中等3秒', look: 'head start', when: ready },
        { at: '@row1', text: () => (desk().morph > .98 ? '先等4秒，途中不用等' : '把等待搬到最前面'), look: 'head start', when: () => ready() && desk().morph > .3 },
        { at: '@tail0,13', text: '第14秒播完', look: 'hot side beside', when: () => ready() && desk().morph > .98 },
        { at: '@tail1,13', text: '第14秒播完', look: 'hot side beside', when: () => ready() && desk().morph > .98 }
      ]);
      const done = () => {
        guide.replay = () => { hold(); watch('4塊等待會跑到哪裡？'); desk().morph = 0; app.scene.wake(); wait(.8, go); };
        tell('兩次都等了4秒，也都在第14秒播完', '一次分散在播放途中，另一次先等完，所以看起來更順。');
        free(next('它們怎麼知道該等、該繼續？'));
      };
      const go = () => { hold(); watch('4塊等待會跑到哪裡？'); glide(0, 1, 3.4, value => { desk().morph = value; }, { curve: steady, done: () => wait(.8, done) }); };
      if (guide.jump) { lay(runs[1].steps, runs[1].end, { known: 20 }); rows({ morph: 1 }); desk().duel = 1; done(); return; }
      lay(runs[1].steps, runs[1].end, { known: 20 });
      rows({ morph: 0 });
      fade('duel', 1, .7);
      guide.replay = null;
      tell('按下去就播，加起來等了幾秒？', '開始播之前等1秒，播放途中轉圈等3秒，加起來是4秒。');
      free({ text: '把等待都搬到最前面', act: go });
    }
  };

  const TOUR = 'dddppp';
  const cardsOf = moves => replayCards([...moves], SLOTS, TOTAL).steps;
  const inHand = who => { const { step, last } = doing(), now = step || last; return now ? now.waits[who] : false; };
  const holding = who => { const { step, last, t } = doing(), was = Boolean(last) && last.hands[who] !== null, is = step ? step.hands[who] !== null : was; return was && is ? true : was ? t < .15 : is && t > .85; };
  const woken = who => { const { step } = doing(); return Boolean(step) && step.wake === who; };
  const left = name => { const { step, last, t } = doing(), now = step && t > .5 ? step : last; return now ? now[name] : name === 'empties' ? SLOTS : 0; };
  const cardNames = extra => names([
    { at: '@padE', text: () => '空位牌' + left('empties') + '張', when: () => plain() && desk().cards > .9 && !(extra && extra.terms) },
    { at: '@padF', text: () => '片段牌' + left('fulls') + '張', when: () => plain() && desk().cards > .9 && !(extra && extra.terms) },
    { at: '@padD', text: () => (holding('d') ? '下載拿著牌' : '下載的手上'), look: 'pale', when: () => plain() && desk().cards > .9 && !inHand('d') && !woken('d') && !(extra && extra.terms) },
    { at: '@padD', text: '有牌了，下載醒了', look: 'hot', when: () => plain() && woken('d') },
    { at: '@padD', text: '下載在等空位牌', look: 'hot', when: () => plain() && desk().cards > .9 && inHand('d') },
    { at: '@padP', text: () => (holding('p') ? '播放拿著牌' : '播放的手上'), look: 'pale', when: () => plain() && desk().cards > .9 && !inHand('p') && !woken('p') && !(extra && extra.terms) },
    { at: '@padP', text: '有牌了，播放醒了', look: 'hot', when: () => plain() && woken('p') },
    { at: '@padP', text: '播放在等片段牌', look: 'hot', when: () => plain() && desk().cards > .9 && inHand('p') },
    ...((extra && extra.terms) || [])
  ]);
  const slower = at => { const step = desk().ops[Math.floor(at + 1e-6)]; return step && step.wake ? .5 : 1; };
  const layCards = (moves, at, more) => { const steps = cardsOf(moves); lay(steps, at === undefined ? steps.length : at, Object.assign({ net: [], ruler: 0, marks: 0, cards: 1, pace: slower }, more)); return steps; };
  const TURNS = [
    { at: 'padE', act: '下載：先拿一張空位牌', say: ['下載和播放各做各的，怎麼知道對方做完了？', '用牌子。一張空位牌代表一個空位，要先拿到牌才能放。'] },
    { at: 'slot0', act: '把第1段放進去', say: ['下載拿到1張空位牌', '有這張牌，就一定有地方可以放。空位牌剩2張。'] },
    { at: 'padD', act: '把牌翻過來交出去', say: ['第1段放好了，牌還在下載手上', '播放還不知道有東西可以播。'] },
    { at: 'padF', act: '播放：拿一張片段牌', say: ['翻過來變成片段牌', '一張片段牌代表有一段可以播，播放看到牌就知道了。'] },
    { at: 'slot0', act: '拿走第1段來播', say: ['播放拿到1張片段牌', '有這張牌，就一定有東西可以播。'] },
    { at: 'padP', act: '把牌翻回來還回去', say: ['第1段拿走了，牌還在播放手上', '下載還不知道多了一個空位。'] }
  ];
  const cards = {
    name: '牌子', camera: 'film',
    enter() {
      cardNames();
      this.turn = guide.jump ? TURNS.length : 0;
      layCards(TOUR, this.turn, guide.jump ? null : { cards: 0 });
      if (!guide.jump) fade('cards', 1, .7);
      guide.dims = [{ kind: 'area', points: () => (guide.busy || desk().cards < .95 || this.turn >= TURNS.length ? [] : [table.stage.stream.outline(TURNS[this.turn].at).map(app.scene.project)]) }];
      this.say();
    },
    say() {
      guide.replay = this.turn ? () => { rewinding('再看一次剛才的動作'); rollTo(this.turn - 1, () => { watch('牌會怎麼走？'); wait(.5, () => rollTo(this.turn, () => { guide.busy = false; this.say(); }, 1.15)); }, 2); } : null;
      if (this.turn >= TURNS.length) {
        tell('又變回3張空位牌', '牌從頭到尾都是3張，拿走一張就少一張，用完翻面交給對方。');
        free(next('要是牌被拿光了呢？'));
        return;
      }
      tell(...TURNS[this.turn].say);
      free({ text: TURNS[this.turn].act, act: () => this.go() });
    },
    go() {
      if (guide.busy) return;
      guide.busy = true;
      guide.replay = null;
      for (const button of all('#acts button')) button.disabled = true;
      paintAgain();
      this.turn++;
      rollTo(this.turn, () => this.say(), 1.15);
    },
    fits(id) { const at = this.turn < TURNS.length && !guide.busy ? TURNS[this.turn].at : null; return Boolean(at) && (id === at || (id === 'tray' && at === 'slot0')); },
    touch(id) { if (this.fits(id)) this.go(); },
    hover(id) { return this.fits(id); }
  };

  const runOut = {
    name: '牌拿光了', camera: 'film', same: true,
    enter() {
      cardNames();
      if (!guide.jump || !this.played) { this.begin('any'); return; }
      this.moves = this.played;
      layCards(this.moves);
      this.goal = 'done';
      this.named();
    },
    begin(goal) {
      this.moves = TOUR;
      this.goal = goal;
      this.wrong = 0;
      guide.replay = null;
      layCards(this.moves);
      this.say();
    },
    walk() {
      const last = desk().ops[desk().ops.length - 1];
      if (this.goal === 'done') $('#acts .main').click(); else this.press(last.waits.d ? 'P' : 'D');
    },
    say() {
      const last = desk().ops[desk().ops.length - 1], d = { choice: true, text: '下載一段', act: () => this.press('D'), off: last.waits.d || (last.loaded && !last.waits.d) }, p = { choice: true, text: '播放一段', act: () => this.press('P'), off: last.waits.p };
      if (last.waits.d) tell('空位牌拿光了，下載只能等', '它手上沒有牌，不能放。讓播放做一段，看看會怎樣。');
      else if (last.waits.p) tell('片段牌拿光了，播放只能等', '它手上沒有牌，不能拿。讓下載做一段，看看會怎樣。');
      else if (last.loaded) { tell('10段都下載好了，牌還沒有拿光過', '再來一次，這次一直按同一個。'); free({ text: '再來一次', act: () => this.begin(this.goal) }, skip); return; }
      else if (this.goal === 'any') tell('想辦法把其中一種牌拿光', this.wrong < 4 ? '現在按一次，它會自己拿牌、做事、交牌。' : '現在空位牌' + last.empties + '張、片段牌' + last.fulls + '張。一直按同一個，牌就會愈來愈少。');
      else tell(this.goal === 'd' ? '這次把空位牌拿光' : '這次把片段牌拿光', '下載要拿空位牌，播放要拿片段牌。');
      free(d, p, skip);
    },
    press(move) {
      if (guide.busy) return;
      const old = desk().ops.length, focus = move === 'D' ? 0 : 1;
      this.moves += move;
      this.wrong++;
      const steps = cardsOf(this.moves);
      desk().ops = scored(steps);
      guide.busy = true;
      guide.replay = null;
      for (const button of all('#acts button')) button.disabled = true;
      paintAgain();
      const woke = steps.slice(old).find(step => step.wake);
      rollTo(steps.length, () => {
        if (woke && (this.goal === 'any' || this.goal === woke.wake)) { this.played = this.moves; this.woke = woke.wake; this.goal = 'done'; this.after(old); return; }
        this.say();
        const button = all('#acts .choice')[focus];
        if (button && !button.disabled) button.focus({ preventScroll: true });
      }, 1.6);
    },
    after(old) {
      const d = this.woke === 'd';
      guide.replay = () => { rewinding('誰把它叫醒的？'); rollTo(old, () => wait(.6, () => { hold(); watch('誰把它叫醒的？'); rollTo(desk().ops.length, () => wait(.5, () => this.after(old)), 1.1); })); };
      tell((d ? '播放' : '下載') + '一交出牌，' + (d ? '下載' : '播放') + '就醒了', '牌直接到它手上，它就把剛才停住的那一段做完。等的時候不用一直去問對方好了沒。');
      free({ quiet: true, text: '換另一種牌', act: () => this.begin(d ? 'p' : 'd') }, { text: '這種牌叫什麼？', act: () => this.named() });
    },
    named() {
      guide.replay = null;
      tell('這種牌叫號誌（Semaphore）', '拿牌叫wait，拿不到就停下來等。交牌叫signal，有人在等就會被叫醒。');
      free({ quiet: true, text: '再玩一次', act: () => this.begin('any') }, next('要是一次斷線5秒呢？'));
    }
  };

  const outage = Object.assign(waiting({
    net: LONG_CUT, latest: 9, leap: 3, slots: () => far.slots, chose: seconds => { far.start = seconds; },
    intro: () => [far.slots + '個位子，先存幾秒再播？', '第7秒到第11秒都沒有網路。目標一樣，從頭到尾不轉圈，第' + play(LONG_CUT, 12, 1).end + '秒播完。']
  }), {
    name: '一次斷5秒', camera: 'film', live: false,
    enter() {
      if (!guide.jump || !far.start) { this.choose(); return; }
      const run = this.run(far.start);
      this.going = true;
      names(this.reader());
      lay(run.steps, run.end, { net: LONG_CUT, slots: far.slots, known: 20, pace: pace, seconds: run.end > 16 ? 20 : 16 });
      this.finish(run);
    },
    choose() {
      this.going = this.tail = null;
      this.picking = true;
      guide.replay = null;
      names(this.reader());
      lay([], 0, { net: LONG_CUT, slots: far.slots, known: 20 });
      tell('這次一斷就是5秒，要幾個位子才夠？', '第7秒到第11秒都沒有網路。先選幾個位子，再決定先存幾秒。');
      free(...[3, 6, 12].map(slots => ({ choice: true, text: slots + '個位子', act: () => { far.slots = slots; this.picking = false; this.begin(); } })), skip);
    },
    walk() {
      if (this.going) $('#acts .main').click();
      else if (this.picking) all('#acts .choice')[1].click();
      else if (this.saved < 6) this.more(3);
      else this.start();
    },
    finish(run) {
      const why = this.show(run), slots = far.slots, start = far.start, most = Math.max(...run.steps.map(step => step.count));
      const again = { quiet: true, text: '再試一次', act: () => this.begin() }, other = { text: '換幾個位子', act: () => this.choose() };
      if (run.stalls === 0 && run.end === 16) {
        far.solved = start;
        tell('撐過去了，途中一次都沒有轉圈', '斷線5秒會播掉5段。網路回來的那一秒，新的一段還在下載，所以要先存6段。');
        free({ quiet: true, text: '換幾個位子', act: () => this.choose() }, next(slots === 12 ? '只給6個位子夠不夠？' : '給12個位子會更好嗎？'));
        return;
      }
      if (run.stalls === 0) tell('途中沒有轉圈，可是第' + run.end + '秒才播完', '等到第' + (start + 1) + '秒才開始播。' + slots + '個位子滿了以後，再等也存不了更多。');
      else if (slots === 3) tell('3個位子撐不過5秒，途中等了' + run.waited + '秒', '最多只能存3段，網路要斷5秒。再怎麼等，也只有3個位子。');
      else tell('途中轉圈' + run.stalls + '次，等了' + run.waited + '秒', '有' + slots + '個位子，可是開始播的時候只存了' + run.steps[start - 1].count + '段，斷線的時候不夠播。');
      if (slots === 3) free(again, other, Object.assign(next('直接看6個和12個'), { quiet: true })); else free(Object.assign(again, { quiet: false }), Object.assign(other, { quiet: true }), Object.assign(next('直接看6個和12個'), { quiet: true }));
    }
  });

  function pairUp(net, runs, heads, more) {
    lay(runs[1].steps, runs[1].end, { net: net, slots: 12, known: 20, duel: 1 });
    Object.assign(desk(), { rows: runs.map(run => ({ steps: run.steps, at: 0 })), morph: 1, spots: [] });
    label(heads.map((text, i) => ({ at: '@row' + i, text: text, look: 'head start', when: () => desk().duel > .9 })));
    const end = Math.max(...runs.map(run => run.end));
    const fill = value => { for (const row of desk().rows) row.at = Math.floor(value + 1e-6); };
    const go = () => { hold(); watch(more.watch); fill(0); glide(0, end, end * .16, fill, { curve: steady, delay: .5, done: () => wait(.7, done) }); };
    const done = () => { guide.replay = go; fill(99); more.done(); };
    if (more.still) { fill(99); guide.replay = null; more.done(); return; }
    if (guide.jump || calm()) { fill(99); done(); return; }
    go();
  }
  const wider = {
    name: '位子再多', camera: 'film', same: true,
    enter() {
      const runs = [6, 12].map(slots => play(LONG_CUT, slots, 6)), most = Math.max(...runs[1].steps.map(step => step.count));
      pairUp(LONG_CUT, runs, ['6個位子，先存6秒', '12個位子，先存6秒'], {
        watch: '多6個位子，會不會更早播完？',
        done: () => { tell('多了6個位子，結果一模一樣', '兩邊都是第16秒播完，途中都沒有轉圈。最多只存到' + most + '段，多出來的位子用不到。'); free(next('網路一直很慢的話呢？')); }
      });
    }
  };

  let bet = null;
  const slowly = Object.assign({
    name: '網路很慢', camera: 'film',
    enter() {
      this.tail = null;
      names(this.reader());
      const run = play(SLOW_NET, 3, 1);
      const quick = () => 2.6;
      const done = () => {
        guide.replay = () => { this.unread(); rewinding('下載跟得上嗎？'); rollTo(0, () => wait(.4, go), 12); };
        this.tail = true;
        tell('途中轉圈' + run.stalls + '次，等了' + run.waited + '秒，第' + run.end + '秒播完', '每播一段就要等一段。換成12個位子，會不會比較順？');
        const answer = value => () => { bet = value; toStep(beside(1)); };
        free({ choice: true, text: '會', act: answer(true) }, { choice: true, text: '不會', act: answer(false) }, Object.assign(next('直接看'), { quiet: true }));
      };
      const go = () => { hold(); watch('下載跟得上嗎？'); rollTo(run.end, () => wait(.6, done), 1); };
      if (guide.jump) { lay(run.steps, run.end, { net: SLOW_NET, known: 20, pace: quick, seconds: 20 }); done(); return; }
      lay(run.steps, 0, { net: SLOW_NET, known: 20, pace: quick, seconds: 20 });
      guide.replay = null;
      tell('要是網路一直都很慢呢？', '2秒才下載得到1段，可是影片1秒就播掉1段。');
      free({ text: '播播看', act: go });
    },
    walk() { ($('#acts .main') || $('#acts .choice')).click(); }
  }, readable);
  const useless = {
    name: '位子沒用', camera: 'film', same: true,
    enter() {
      const runs = [3, 12].map(slots => play(SLOW_NET, slots, 1)), most = Math.max(...runs[1].steps.map(step => step.count));
      pairUp(SLOW_NET, runs, ['3個位子', '12個位子'], {
        watch: '多9個位子，會不會比較順？',
        done: () => { tell((bet === false ? '猜對了，' : '') + '一模一樣，還是轉圈' + runs[1].stalls + '次', '最多只存了' + most + '段，其他位子一直空著。位子是拿來存的，下載不會因此變快。'); free(next('那要怎樣才不會轉圈？')); }
      });
    }
  };
  const patient = {
    name: '先存夠', camera: 'film', same: true,
    enter() {
      const runs = [play(SLOW_NET, 12, 1), play(SLOW_NET, 12, 10)];
      pairUp(SLOW_NET, runs, ['12個位子，先存1秒', '12個位子，先存10秒'], {
        watch: '等待會跑到哪裡？',
        done: () => { tell('先存10秒，途中就一次都不轉了', '一樣第' + runs[1].end + '秒播完，只是先等完。影片只有10段，所以存得夠。'); free(next('如果是直播呢？')); }
      });
    }
  };
  const endless = {
    name: '如果是直播', camera: 'film', same: true,
    enter() {
      pairUp(SLOW_NET, [play(SLOW_NET, 12, 1), play(SLOW_NET, 12, 10)], ['12個位子，先存1秒', '12個位子，先存10秒'], {
        still: true,
        done: () => { tell('可是直播沒有結尾，先存再多也會用完', '下載一直比播放慢，存的遲早會播完。真的播放器會先把畫質調低，讓每一段變小、好下載。'); free(next('剛才這些東西叫什麼？')); }
      });
    }
  };

  const terms = {
    name: '生產者消費者', camera: 'film',
    enter() {
      app.done.stream = true;
      layCards(TOUR + 'DDdP', undefined);
      this.show(false);
    },
    show(more) {
      const word = (at, text, look) => ({ at: at, text: text, look: look, when: () => desk().cards > .9 });
      if (more) {
        label([word('@net', (narrow() ? '' : '生產者 ') + 'Producer'), word('@screen', (narrow() ? '' : '消費者 ') + 'Consumer'), word('@tray', (narrow() ? '' : '有限的暫存區 ') + 'Bounded Buffer'), word('@padE', '空位牌 empty'), word('@padF', '片段牌 full'), word('@padD', '拿牌 wait()', 'pale'), word('@padP', '交牌 signal()', 'pale')]);
        tell('那需要鎖（Mutex）嗎？', '這裡只有一個在放、一個在拿，位置分開，又照牌子來，所以不用。要是有兩個下載同時要放，就要再加一把鎖，一次只讓一個人放。');
      } else {
        cardNames();
        tell('這叫生產者消費者問題', '下載是生產者，播放是消費者，中間的位子有限。兩種牌各數各的，就不會蓋掉，也不會拿到空的。');
      }
      free({ quiet: true, text: '從頭再玩', act: () => { guess = mine = bet = null; far = { slots: 3, start: null, solved: null }; choose.live = false; hands.played = runOut.played = null; toStep(0); } }, { quiet: true, icon: 'book', open: more, text: more ? '收起專有名詞' : '對照專有名詞', act: () => { this.show(!more); $('#acts [aria-expanded]').focus({ preventScroll: true }); } }, { choice: true, text: '回首頁', act: goHome }, { text: '自己出題玩', act: () => openLab('stream') });
    }
  };

  return [opening, reveal, hands, forced, first, choose, compare, moved, cards, runOut, outage, wider, slowly, useless, patient, endless, terms];
}
