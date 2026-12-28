/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const FILM_NET = [1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0];
const LONG_CUT = [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1];
const SLOW = { net: [1], each: 2 };
function streamStory() {
  const TOTAL = 10, SLOTS = 3, RULER = 22;
  const play = (net, slots, start, each = 1) => simulateBuffer({ net: net, total: TOTAL, slots: slots, start: start, each: each });
  const film = start => play(FILM_NET, SLOTS, start);
  const best = film(1).end;
  const gears = () => table.stage.stream;
  const desk = () => gears().state;
  const now = () => gears().now();
  const wait = (seconds, act) => later(calm() ? 0 : seconds, act);
  let guess = null;
  let halt = null;
  let mine = null;
  let count = null;
  let far = { slots: 3, start: null, solved: null };

  const scored = steps => steps.map((step, i) => {
    const { lift, land, pick, turned, hold, stall } = gears().BEAT, before = steps[i - 1], cues = [];
    if (step.kind === 'take') cues.push([pick, 'lift'], [hold, 'drop']);
    if (step.kind === 'give') cues.push([turned * .7, 'flip'], [hold, 'drop']);
    if (step.kind === 'wait') cues.push([stall, 'stop']);
    if (Number.isInteger(step.play)) cues.push([lift, 'lift']);
    if (step.play === 'wait' && !(before && before.play === 'wait')) cues.push([stall, 'stop']);
    if (step.link === 'full') cues.push([.42, 'stop']);
    if (step.got) cues.push([land, step.over ? 'cover' : 'drop']);
    return Object.assign({ cues: cues }, step);
  });
  function lay(steps, at, more) {
    table.bring('stream');
    Object.assign(desk(), { ops: scored(steps), at: at, slots: SLOTS, total: TOTAL, net: FILM_NET, each: 1, known: 0, seen: 0, seconds: 16, times: 1, spots: [], peek: -1, pace: null, brief: false, hum: '', ghost: 1, knock: 0, pads: { E: 1, F: 1, D: 1, P: 1 } }, more);
    for (const name of ['ruler', 'marks']) fade(name, more && more[name] === 0 ? 0 : 1);
    for (const name of ['duel', 'cards']) if (!(more && more[name])) fade(name, 0); else desk()[name] = 1;
  }
  function fade(name, to, seconds = .5, done) {
    const state = desk();
    if (guide.jump) state[name] = to;
    if (state[name] === to) { if (done) done(); return; }
    glide(state[name], to, seconds, value => { state[name] = value; }, { done: done });
  }
  const long = end => { const to = end > 16 ? RULER : 16; if (desk().seconds !== to) fade('seconds', to, .6); };

  function perform(beats, done) {
    const go = i => {
      if (i === beats.length) { done(); return; }
      const beat = beats[i], after = () => wait(beat.hold || 0, () => go(i + 1));
      if (beat.hint) watch(beat.hint);
      if (beat.act) beat.act();
      if (beat.to === undefined) after(); else rollTo(beat.to, after, beat.rate);
    };
    go(0);
  }
  const tempo = quick => at => {
    const ops = desk().ops, k = Math.floor(at + 1e-6), news = step => step && (step.play === 'wait' || step.link === 'cut' || step.link === 'full');
    const speed = i => (news(ops[i]) ? 1 : news(ops[i + 1]) ? 1.35 : quick || 2.2);
    return speed(k - 1) + (speed(k) - speed(k - 1)) * smoothstep(Math.min(1, (at - k) / .4));
  };
  let lit = [], dark = 0;
  function shine(names) {
    const on = Boolean(names) && names.length > 0;
    if (on) lit = names;
    if (!guide.dims.some(item => item.kind === 'shade')) guide.dims.push({ kind: 'shade', amount: () => dark, holes: () => lit.map(name => gears().outline(name).map(app.scene.project)) });
    glide(dark, on ? .24 : 0, .35, value => { dark = value; });
  }
  const unlit = () => { dark = 0; lit = []; };
  function tellOnce(title, note) {
    if ($('#say').textContent !== title || $('#guide').classList.contains('watching')) { tell(title, note); return; }
    $('#note').textContent = note || '';
  }
  function lock(hint) {
    keepCard();
    guide.busy = true;
    guide.replay = null;
    if (hint) watch(hint); else $('#note').textContent = '';
    for (const button of all('#acts button')) button.disabled = true;
    paintAgain();
  }
  function reserve(words, ...buttons) {
    if (guide.jump) return;
    Object.assign(guide, { busy: false, replay: () => {} });
    tell(...words);
    offer(...buttons);
    keepCard();
    guide.replay = null;
  }
  const refocus = index => { const button = all('#acts .choice')[index]; if (button && !button.disabled) button.focus({ preventScroll: true }); };

  const cramped = () => narrow() || short();
  const plain = () => desk().duel < .05 && !(guide.reel && guide.reel.to < desk().at);
  const timed = () => desk().net.length > 0;
  function netSay() {
    const f = now();
    if (f.cut) return ['斷線了', true];
    if (f.blocked) return [timed() ? '沒有空位，在等' : '下載在等', true];
    if (f.next === null) return [cramped() ? '下載完了' : '全部下載好了', false];
    return [desk().each > 1 ? (cramped() ? '1段要' : '下載1段要') + desk().each + '秒' : '下載', false];
  }
  function screenSay() {
    const f = now();
    if (desk().hum) return [desk().hum, false];
    if (f.stuck) return ['轉圈圈，等第' + ((f.shown || 0) + 1) + '段', true];
    if (!f.shown) return ['還沒開始播', false];
    if (f.shown === desk().total && !f.step) return ['播完了', false];
    return [desk().brief ? '播放中' : '播第' + f.shown + '段', false];
  }
  const traySay = () => { const n = now().count; return n === 0 ? '暫存區是空的' : n === desk().slots ? n + '個位子都滿了' : '存了' + n + '段'; };
  const detail = () => plain() && !desk().brief;
  const by = name => () => '@' + (short() ? 'flank' : 'EF'.includes(name) ? 'low' : 'pad') + name;
  const tape = { at: '@tape', text: '播出來的順序', look: 'left tape', when: () => plain() && !desk().ops.slice(0, Math.ceil(desk().at)).some(step => step.play !== null) };
  const plates = extra => label([
    { at: '@net', text: () => netSay()[0], glow: () => netSay()[1], when: plain },
    { at: '@screen', text: () => screenSay()[0], glow: () => screenSay()[1], when: plain },
    { at: () => (short() ? '@under' : '@tray'), text: traySay, look: 'low', when: () => detail() && !(cramped() && timed()) && !(short() && desk().ops.filter(step => step.play !== null).length > 6) },
    { at: '@take', text: '下一個播', look: 'aim take', when: () => detail() && !(cramped() && timed()) && desk().slots <= 3 && now().count > 0 },
    ...(extra || [])
  ]);
  const skip = { quiet: true, text: '先跳過', act: () => toStep(beside(1)) };

  function moment(second) {
    const step = desk().ops[second], slots = desk().slots;
    const screen = step.play === 'save' ? '還沒開始播，先存著' : step.play === 'wait' ? '在轉圈，等第' + (step.shown + 1) + '段' : '播第' + step.play + '段';
    const net = step.link === 'down' ? '下載第' + step.got + '段' : step.link === 'load' ? '第' + step.next + '段還在下載' : step.link === 'cut' ? '網路斷了，沒有下載' : step.link === 'full' ? '網路是通的，可是' + slots + '個位子都滿了，沒地方放' : TOTAL + '段都下載好了';
    return ['第' + (second + 1) + '秒：' + screen, net + '，暫存區' + (step.count ? '有' + step.count + '段' : '是空的') + '。'];
  }
  const TIP = '點下面任一秒，看看當時發生了什麼';
  const readable = {
    canRead() { return !guide.busy && plain() && desk().ruler > .5 && timed() && Boolean(this.tail); },
    reader(spot) {
      const said = () => moment(desk().peek);
      const move = by => { const at = desk().spots.length === 1 ? desk().spots[0] : -1; this.look(clamp(at < 0 ? 0 : at + by, 0, desk().ops.length - 1)); };
      return [
        { at: spot || '@ruler', text: TIP, look: spot ? 'tip' : 'start tip', when: () => this.canRead() && desk().peek < 0, act: () => move(1), props: { role: 'slider', 'aria-label': TIP + '，左右鍵換一秒', 'aria-valuemin': 1, onkeydown: event => { const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key]; if (!by || !this.canRead()) return; event.preventDefault(); event.stopPropagation(); move(by); } } },
        { at: () => '@sec' + Math.max(0, desk().peek), text: () => (desk().peek < 0 ? '' : said()[0] + '，' + said()[1].slice(0, -1)), look: 'read', when: () => this.canRead() && desk().peek >= 0 }
      ];
    },
    look(second) {
      if (!this.canRead()) return;
      this.told = 0;
      tapped = true;
      Object.assign(desk(), { spots: [second], peek: -1, seen: desk().ops.length });
      keepCard();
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
  const hinted = note => note + (cramped() && !tapped ? '點尺上任一秒可以細看。' : '');

  const opening = {
    name: '又轉圈圈', camera: 'screen', travel: 1.6,
    enter() {
      unlit();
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
      unlit();
      lay(film(1).steps, 3.24, { ruler: 0, marks: 0 });
      label([
        { at: '@net', text: narrow() ? '還在下載' : '第3段還在下載', when: plain },
        { at: '@screen', text: () => screenSay()[0], look: 'hot', when: plain }
      ]);
      const done = () => {
        guide.replay = () => { hold(); watch('要播的第3段在哪裡？'); desk().at = 3.24; app.scene.wake(); wait(.8, run); };
        tell((guess === 'wait' ? '猜對了，' : '') + '這支影片沒有壞，它在等第3段', '影片是一段一段下載的，這一段還沒好，播放只能先停住。');
        free(next('我來試試看'));
      };
      const run = () => rollTo(3.6, () => wait(.5, done), .3);
      if (guide.jump) { desk().at = 3.6; done(); return; }
      hold();
      watch('要播的第3段在哪裡？');
      wait(2.2, run);
    }
  };

  const START = ['put', 'put', 'get'];
  const hands = {
    name: '換你來等', camera: 'film',
    enter() {
      unlit();
      if (guide.jump && this.played) {
        this.ops = this.played;
        this.seen = { empty: true, full: true };
        const steps = replayBuffer(this.ops, SLOTS, TOTAL).steps;
        lay(steps, steps.length, { net: [] });
        plates();
        this.say();
        return;
      }
      if (guide.jump) { this.begin(); return; }
      this.meet();
    },
    meet() {
      let shown = 0;
      this.fresh();
      lay(replayBuffer(this.ops, SLOTS, TOTAL).steps, 0, { net: [] });
      label([
        { at: '@net', text: narrow() ? '下載：放進去' : '下載：負責放進去', when: () => plain() && shown > 0 },
        { at: '@screen', text: narrow() ? '播放：拿出來' : '播放：負責拿出來', when: () => plain() && shown > 1 },
        { at: '@tray', text: '暫存區：只有3個位子', look: 'low', when: () => plain() && shown > 2 }
      ]);
      const done = () => { plates(); guide.replay = () => this.meet(); this.say(); };
      const meet = n => () => { shown = n; app.scene.wake(); };
      reserve(['先讓影片轉圈圈', '下載一次放一段進去，播放一次拿走一段。'], { choice: true, text: '下載一段' }, { choice: true, text: '播放一段' }, skip);
      hold();
      perform([{ hint: '先看這三樣東西在做什麼', hold: 1.5 }, { act: meet(1), to: 2, rate: 1.05, hold: .5 }, { act: meet(2), to: 3, rate: .75, hold: .7 }, { act: meet(3), hold: 1.9 }], done);
    },
    fresh(seen) {
      this.ops = START.slice();
      this.seen = seen || { empty: false, full: false };
      this.wrong = 0;
      this.tried = {};
      this.last = null;
      guide.replay = null;
    },
    begin(seen) {
      this.fresh(seen);
      lay(replayBuffer(this.ops, SLOTS, TOTAL).steps, START.length, { net: [] });
      plates();
      this.say();
    },
    goal() { return !this.seen.empty ? 'empty' : !this.seen.full ? 'full' : 'done'; },
    walk() {
      const last = desk().ops[desk().ops.length - 1], goal = this.goal();
      if (goal === 'done') $('#acts .main').click();
      else this.press(goal === 'empty' ? (last.playing === 'wait' ? 'put' : 'get') : last.blocked ? 'get' : 'put');
    },
    say() {
      const last = desk().ops[desk().ops.length - 1], goal = this.goal(), thirsty = last.playing === 'wait';
      const put = { choice: true, text: last.blocked ? '下載在等' : '下載一段', act: () => this.press('put'), off: last.blocked || last.loaded }, get = { choice: true, text: thirsty ? '播放在等' : '播放一段', act: () => this.press('get'), off: thirsty };
      if (goal === 'done') {
        const row = last.tray.filter(Boolean), mixed = row.some((n, i) => i > 0 && n < row[i - 1]);
        tellOnce('空了，播放要等。滿了，下載要等', mixed ? '前面的位子空了，就拿來放新的。下一段還是從第' + Math.min(...row) + '段開始播。' : '在等的那一邊什麼都不用做，另一邊做完，它就自己接下去。');
        free({ quiet: true, text: '再玩一次', act: () => this.begin() }, next('要是不等呢？'));
        return;
      }
      if (last.loaded) {
        const again = { text: '再來一次', act: () => this.begin(this.seen) }, way = goal === 'empty' ? '這次先一直播放，不要下載，看看會怎樣。' : '這次先一直下載，不要播放，看看會怎樣。';
        if (last.ended) { tellOnce('10段都播完了，' + (goal === 'empty' ? '沒有轉圈圈' : '下載沒有停下來過'), way); free(again, skip); return; }
        tellOnce('10段都下載好了，後面不會再等了', '還有' + last.count + '段沒播，可以把它播完，或是重來一次。' + way);
        free(again, get, skip);
        return;
      }
      if (thirsty) tellOnce('轉圈圈了，3個位子都是空的', '沒有下一段可以播，播放只能等。下載一段看看。');
      else if (last.blocked) tellOnce('3個位子都滿了，第' + last.next + '段沒地方放', '下載只能等。播放一段看看。');
      else if (this.wrong >= 3) tellOnce(goal === 'empty' ? '先讓影片轉圈圈' : '換成讓下載停下來', goal === 'empty' ? (this.wrong < 6 ? '暫存區裡還有東西，影片就還有得播。' : '先不要下載，一直按「播放一段」。') : this.wrong < 6 ? '暫存區裡還有空位，下載就還放得進去。' : '先不要播放，一直按「下載一段」。');
      else if (goal === 'empty') tellOnce('先讓影片轉圈圈', this.last === 'full' ? '剛才播放一拿走，下載就自己動了。它怎麼知道的？先記著。' : '下載一次放一段進去，播放一次拿走一段。');
      else tellOnce('換成讓下載停下來', this.last === 'empty' ? '剛才下載一放好，播放就自己動了。它怎麼知道的？先記著。' : '想辦法讓下載沒有地方可以放。');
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
      const done = () => {
        if (was.playing === 'wait' && last.playing !== 'wait') { this.seen.empty = true; this.last = 'empty'; }
        if (was.blocked && !last.blocked) { this.seen.full = true; this.last = 'full'; }
        if (this.goal() !== goal) this.wrong = 0;
        if (this.goal() === 'done') this.played = this.ops.slice();
        this.say();
        refocus(focus);
      };
      const follows = steps.length > old + 1, news = last.playing === 'wait' || last.blocked, first = !this.tried[op];
      this.tried[op] = true;
      const stale = was.playing === 'wait' || was.blocked;
      lock(stale ? (op === 'put' ? '看看播放會不會自己動' : '看看下載會不會自己動') : '');
      if (follows) perform([{ to: old + 1, rate: 1.25, hold: .45 }, { to: steps.length, rate: .9, hold: .7 }], done);
      else perform([{ to: steps.length, rate: news ? 1.15 : first ? 1.2 : 1.7, hold: news ? .35 : 0 }], done);
    }
  };

  const forced = {
    name: '不等會怎樣', camera: 'film',
    enter() {
      unlit();
      const steps = () => replayBuffer(['put', 'put', 'put', 'force', 'get', 'get', 'get'], SLOTS, TOTAL).steps;
      const covered = () => plain() && desk().at >= 3.98 && desk().at < 4.05 && desk().ghost > .5;
      plates([
        tape,
        { at: '@old', text: '第1段被蓋掉了', look: 'hot', when: covered },
        { at: '@out', text: '現在應該播第1段', look: 'hot low', when: () => plain() && guide.busy && now().shown === 4 && desk().at < 5.1 }
      ]);
      const done = () => {
        guide.replay = () => { rewinding('第1段會怎麼樣？'); desk().ghost = 1; rollTo(3, () => { desk().knock = 1; app.scene.wake(); wait(.6, go); }, 2.4); };
        tell('還沒播的第1段不見了，播成4、2、3', '這是故意做錯給你看的。真的播放器滿了會先停住，等播放拿走一段再放。');
        free(next('真的下載一次看看'));
      };
      const go = () => {
        hold();
        perform([
          { hint: '第1段會怎麼樣？', to: 4, rate: .72, hold: 2.3 },
          { hint: '播出來會是什麼順序？', act: () => fade('ghost', 0, .6), hold: .7 },
          { act: () => { desk().knock = 0; }, to: 5, rate: .8, hold: 1.5 },
          { to: 7, rate: 1.25, hold: .5 }
        ], done);
      };
      if (guide.jump) { lay(steps(), 7, { net: [], ghost: 0 }); done(); return; }
      lay(steps(), 3, { net: [] });
      guide.replay = null;
      fade('knock', 1, .8);
      tell('如果滿了還是硬放呢？', '3個位子都還沒播，第4段又來了。');
      free({ text: '把第4段硬放進去', act: go });
    }
  };

  const first = Object.assign({
    name: '按下去就播', camera: 'film',
    enter() {
      unlit();
      this.tail = null;
      plates(this.reader());
      const run = film(1);
      const done = () => {
        guide.replay = () => { this.unread(); desk().times = 0; rewinding('哪裡會轉圈圈？'); rollTo(0, () => wait(.4, again)); };
        Object.assign(desk(), { brief: false, pace: null });
        long(run.end);
        this.tail = true;
        desk().spots = run.steps.map((step, i) => (step.play === 'wait' && run.steps[i - 1].play !== 'wait' ? i : -1)).filter(i => i >= 0);
        tell('途中轉圈' + run.stalls + '次，等了' + run.waited + '秒，第' + run.end + '秒播完', hinted('第一次等1秒，第二次等2秒，都是斷線後存的播完了。'));
        free(next('換我決定什麼時候播'));
      };
      const tail = [
        { hint: '存的播完了，第3段還在下載', to: 3.55, rate: .62, hold: 1.1 },
        { to: 3.94, rate: .62 },
        { hint: '下載好了，規則是下一秒才能播', to: 4, rate: .5, hold: 1.9 },
        { hint: '後面還會不會轉圈？', act: () => { desk().pace = tempo(); }, to: run.end, rate: 1, hold: .4 },
        { act: () => fade('times', 1, .6), hold: .8 }
      ];
      const again = () => { hold(); desk().brief = true; desk().pace = null; perform([{ hint: '網路斷了，影片會馬上停嗎？', to: 3, rate: .9, hold: .5 }, { to: 3.14, rate: .7 }, ...tail], done); };
      const answer = value => () => {
        halt = value;
        shine(null);
        hold();
        desk().brief = true;
        perform([{ hint: value === false ? '猜對了，還有第2段可以播' : '沒有馬上停，還有第2段可以播', to: 3, rate: .7, hold: .6 }, { to: 3.14, rate: .7 }, ...tail], done);
      };
      const ask = () => {
        desk().brief = false;
        shine(['net', 'slot1', 'screen']);
        tell('網路斷了，影片會馬上停嗎？', '看看中間還有什麼。');
        free({ choice: true, text: '會', act: answer(true) }, { choice: true, text: '不會', act: answer(false) });
      };
      if (guide.jump) { lay(run.steps, run.end); done(); return; }
      lay(run.steps, 0, { times: 0 });
      tell('真的播一次，不過網路中間會斷線', '這裡的規則：影片' + TOTAL + '段，1秒播1段，網路通的時候1秒下載1段。');
      free({ text: '按下去就播', act: () => { hold(); desk().brief = true; perform([{ hint: '先播到第一次斷線', to: 2.08, rate: 1, hold: .5 }], ask); } });
    },
    walk() { ($('#acts .main') || all('#acts .choice')[1]).click(); }
  }, readable);

  const waiting = plan => Object.assign({
    run(start) { return play(plan.net, plan.slots(), start); },
    begin() {
      keepCard();
      guide.replay = null;
      this.tail = null;
      this.saved = 0;
      this.going = false;
      plates([...this.reader(), ...(plan.plates ? plan.plates(this) : [])]);
      lay(simulateBuffer({ net: plan.net, total: TOTAL, slots: plan.slots(), start: 20 }).steps, 0, { net: plan.net, slots: plan.slots(), known: RULER });
      if (plan.tall) reserve(...plan.tall);
      if (this.live) { this.clock(); return; }
      tell(...plan.intro());
      free({ choice: true, text: '先等1秒', act: () => this.more(1) }, plan.leap ? { choice: true, text: '先等' + plan.leap + '秒', act: () => this.more(plan.leap) } : null, calm() || !plan.clock ? null : { quiet: true, text: '改成時間自己走', act: () => { this.live = true; this.begin(); } });
    },
    more(by) {
      this.saved = Math.min(plan.latest, this.saved + by);
      hold();
      const full = desk().ops[this.saved - 1].link === 'full';
      watch(by > 1 ? '這幾秒有沒有下載到？' : '下載到了嗎？');
      rollTo(this.saved, () => wait(full ? .5 : 0, () => this.ask()), by > 1 ? 1.8 : full ? .9 : 1.2);
    },
    ask() {
      const slots = plan.slots(), steps = desk().ops.slice(0, this.saved), last = steps[steps.length - 1], cut = steps.filter(step => step.link === 'cut').length, lost = steps.filter(step => step.link === 'full').length;
      const why = last.link === 'cut' ? '第' + last.second + '秒斷線，沒有下載到。' : last.link === 'full' ? '第' + last.second + '秒網路是通的，可是' + slots + '個位子都滿了，第' + last.next + '段沒有地方放，停在外面。' : last.count === slots ? slots + '個位子都滿了。' + (cut ? '花了' + this.saved + '秒，因為有' + cut + '秒斷線。' : '') : '還有' + (slots - last.count) + '個空位。';
      tell('過了' + this.saved + '秒，存了' + last.count + '段', why + (lost > 1 ? '已經停了' + lost + '秒。' : ''));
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
      this.play(run);
    },
    play(run) {
      hold();
      this.unread();
      Object.assign(desk(), { brief: true, pace: tempo() });
      long(run.end);
      const rest = () => { Object.assign(desk(), { spots: [], brief: true, pace: tempo() }); };
      const beats = plan.beats ? plan.beats(run, this) : [];
      perform([{ hint: plan.hint, hold: .2 }, ...beats, { hint: beats.length ? '後面呢？' : null, act: rest, to: run.end, rate: 1, hold: .5 }], () => { Object.assign(desk(), { brief: false, pace: null }); this.stop = null; this.finish(run); });
    },
    show(run) {
      const why = explainBuffer(run), start = run.steps.findIndex(step => step.play !== 'save');
      this.tail = true;
      desk().spots = run.stalls && why.lost.length ? [why.lost[0] - 1, why.stall - 1] : [];
      guide.replay = () => { this.unread(); rewinding(plan.hint); rollTo(start, () => wait(.4, () => this.play(run))); };
      return why;
    }
  }, readable);

  const choose = Object.assign(waiting({
    net: FILM_NET, latest: 8, clock: true, tall: [['等久一點，反而又轉圈了', '第5秒網路是通的，可是沒地方放，少下載了1段，後面就接不上。第16秒才播完。'], { text: '再試一次' }, { quiet: true, text: '存3秒、4秒、5秒差在哪裡？' }], hint: '途中會不會轉圈圈？', slots: () => SLOTS, chose: seconds => { mine = seconds; },
    intro: () => ['同一段網路再來一次，先存幾秒再播？', '目標：途中都不轉圈，也不要比剛才的第' + best + '秒晚播完。尺上標了哪幾秒會斷線。'],
    beats: (run, step) => {
      const why = explainBuffer(run);
      if (!run.stalls || !why.lost.length) return [];
      return [{ to: why.stall - .42, rate: 1, hold: .3 }, { hint: '第' + why.lost[0] + '秒少下載1段，現在接不上', act: () => { step.stop = why; desk().spots = [why.lost[0] - 1, why.stall - 1]; app.scene.wake(); }, hold: 2.6 }, { act: () => { step.stop = null; }, hold: 0 }];
    },
    plates: step => [
      { at: () => '@sec' + (step.stop ? step.stop.lost[0] - 1 : 0), text: '這1秒沒有下載到', look: 'hot', when: () => Boolean(step.stop) && plain() },
      { at: () => '@sec' + (step.stop ? step.stop.stall - 1 : 0), text: '現在少1段', when: () => Boolean(step.stop) && plain() && !narrow() }
    ]
  }), {
    name: '什麼時候播', camera: 'film', live: false,
    enter() {
      unlit();
      this.stop = null;
      if (!guide.jump || !mine) { this.begin(); return; }
      const run = film(mine);
      this.going = true;
      plates(this.reader());
      lay(run.steps, run.end, { known: RULER, seconds: run.end > 16 ? RULER : 16 });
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
      if (why.lost.length) tell('等久一點，反而又轉圈了', '第' + why.lost[0] + '秒網路是通的，可是沒地方放，少下載了1段，後面就接不上。第' + run.end + '秒才播完。');
      else tell('途中轉圈' + run.stalls + '次，等了' + run.waited + '秒', '先存' + mine + '秒，只存到' + run.steps[mine - 1].count + '段，後面斷線的時候不夠播。');
      free(again, Object.assign(more, { quiet: true }));
    }
  });

  const compare = Object.assign({}, readable, {
    name: '差在哪裡', camera: 'film', same: true, pick: 3,
    enter() {
      unlit();
      if (!guide.jump) this.pick = 3;
      const facts = () => { const run = film(this.pick); return '先等' + this.pick + '秒，存了' + run.steps[this.pick - 1].count + '段，途中等' + run.waited + '秒，第' + run.end + '秒播完'; };
      plates([
        { at: '@ruler', text: facts, look: 'pale start', when: () => plain() && this.told === 2 },
        { at: '@sec4', text: '這1秒本來可以多下載1段', look: 'hot', when: () => plain() && this.told === 1 },
        ...this.reader('@sec12')
      ]);
      const run = film(this.pick);
      lay(run.steps, 0, { known: RULER, seen: run.end, seconds: run.end > 16 ? RULER : 16 });
      this.show(this.pick, guide.jump);
    },
    tabs() {
      return [3, 4, 5].map(seconds => ({ choice: true, tab: true, text: (narrow() ? '' : '先存') + seconds + '秒', on: seconds === this.pick, act: () => this.show(seconds) }));
    },
    show(seconds, quick) {
      const run = film(seconds), why = explainBuffer(run);
      this.pick = seconds;
      this.told = 0;
      this.tail = null;
      Object.assign(desk(), { ops: scored(run.steps), known: RULER, seen: run.end, spots: [], peek: -1, pace: null });
      long(run.end);
      const texts = {
        3: ['先存3秒：差1段', '第' + why.stall + '秒要播第' + why.missing + '段，可是它這一秒還在下載，下一秒才能播。'],
        4: ['先存4秒：剛好接上', '第12秒播第8段，第9段也在這一秒下載好。換一段網路，答案就不一定是4秒。'],
        5: ['先存5秒：有1秒沒有用到', '第10段本來第13秒會下載好，變成第15秒，就接不上了。']
      };
      const moment = seconds === 5 ? 4 : 11;
      const finish = () => {
        guide.replay = () => this.show(seconds);
        desk().spots = seconds === 5 ? [4, why.stall - 1] : [moment];
        this.told = 2;
        this.tail = true;
        tell(...texts[seconds]);
        free(...this.tabs(), next('等待跑去哪裡了？'));
      };
      if (!quick) reserve(texts[5], ...this.tabs(), { text: '等待跑去哪裡了？' });
      if (quick || calm()) { desk().at = (seconds === 5 ? why.stall - 1 : moment) + .62; finish(); return; }
      hold();
      desk().spots = [moment];
      desk().at = moment;
      if (seconds !== 5) { perform([{ hint: '第12秒，有沒有東西可以播？', hold: 1 }, { to: moment + .62, rate: .5, hold: 1 }], finish); return; }
      perform([
        { hint: '第5秒，下載在做什麼？', hold: .9 },
        { to: moment + .62, rate: .5 },
        { act: () => { this.told = 1; app.scene.wake(); }, hold: 2.2 },
        { hint: '少下載那1段，後來怎麼了？', act: () => { this.told = 0; Object.assign(desk(), { spots: [4, why.stall - 1], at: why.stall - 1 }); }, to: why.stall - .38, rate: .5, hold: 1.6 }
      ], finish);
    }
  });

  const moved = {
    name: '等待去哪了', camera: 'film',
    enter() {
      unlit();
      const runs = [film(1), film(4)], waits = runs.map(run => run.steps.map((step, i) => [step.play, i]).filter(item => !Number.isInteger(item[0])).map(item => item[1]));
      const from = runs[1].steps.map((step, i) => (Number.isInteger(step.play) ? runs[0].steps.findIndex(other => other.play === step.play) : waits[0][waits[1].indexOf(i)]));
      const ready = () => desk().duel > .9;
      let told = false;
      const rows = more => { Object.assign(desk(), { rows: [{ steps: runs[0].steps, at: 99 }, { steps: runs[1].steps, at: 99, from: from }], spots: [] }, more); };
      const rings = () => { guide.dims = [{ kind: 'area', points: () => (told && desk().duel > .95 && desk().morph < .01 ? waits[0].map(i => gears().outline('brick0,' + i).map(app.scene.project)) : []) }]; };
      label([
        { at: '@row0', text: () => (told ? '按下去就播：先等1秒，途中等3秒' : '按下去就播'), look: 'head start', when: ready },
        { at: '@row1', text: '先等4秒，途中不用等', look: 'head start', when: () => ready() && desk().morph > .98 },
        { at: '@tail0,13', text: innerWidth < 340 ? '14秒播完' : '第14秒播完', look: 'hot side beside', when: () => ready() && (desk().morph < .01 || desk().morph > .98) },
        { at: '@tail1,13', text: innerWidth < 340 ? '14秒播完' : '第14秒播完', look: 'hot side beside', when: () => ready() && desk().morph > .98 }
      ]);
      const done = () => {
        guide.replay = () => { hold(); watch('4塊等待會跑到哪裡？'); desk().morph = 0; app.scene.wake(); wait(.8, go); };
        tell('等待沒有不見，只是搬到最前面', '兩次都等了4秒，也都在第14秒播完。先等完，看起來就一路順順的。');
        free(next('它們怎麼知道什麼時候該等？'));
      };
      const go = () => { hold(); watch('4塊等待會跑到哪裡？'); glide(0, 1, 3.4, value => { desk().morph = value; }, { curve: steady, done: () => wait(.9, done) }); };
      const answer = value => () => {
        count = value;
        told = true;
        rings();
        app.scene.wake();
        tell((value === 4 ? '猜對了，' : '') + '開始前等1秒，途中等3秒，一共4秒', '那先等4秒的那一次呢？把這4塊都搬到最前面看看。');
        free({ text: '把等待都搬到最前面', act: go });
      };
      lay(runs[1].steps, runs[1].end, { known: RULER });
      if (guide.jump) { told = true; rows({ morph: 1 }); desk().duel = 1; done(); return; }
      rows({ morph: 0 });
      fade('duel', 1, .7);
      guide.replay = null;
      tell('按下去就播的那一次，一共等了幾秒？', '開始播之前等的也要算。');
      free({ choice: true, text: '3秒', act: answer(3) }, { choice: true, text: '4秒', act: answer(4) });
    },
    walk() { ($('#acts .main') || all('#acts .choice')[1]).click(); }
  };

  const TOUR = 'dddppp';
  const cardsOf = moves => replayCards([...moves], SLOTS, TOTAL).steps;
  const layCards = (moves, at, more) => { const steps = cardsOf(moves); lay(steps, at === undefined ? steps.length : at, Object.assign({ net: [], ruler: 0, marks: 0, cards: 1 }, more)); return steps; };
  const dealt = name => plain() && desk().cards > .9 && desk().pads[name] > .9;
  let ticks = 0;
  const handSay = who => {
    const f = now(), d = who === 'd';
    if (f.waits[who]) return [ticks ? '還在等，過了' + ticks + '秒' : d ? '下載在等空位牌' : '播放在等片段牌', true];
    if (f.woken === who) return [(d ? '拿到空位牌了' : '拿到片段牌了') + (cramped() ? '' : '，現在可以繼續'), true];
    return [d ? '下載的手上' : '播放的手上', false];
  };
  const cardPlates = extra => { ticks = 0; label([
    { at: by('E'), text: () => '空位牌' + now().pile.E + '張', look: 'low flank d', when: () => dealt('E') },
    { at: by('F'), text: () => '片段牌' + now().pile.F + '張', look: 'low flank', when: () => dealt('F') },
    { at: by('D'), text: () => handSay('d')[0], look: 'pale flank d', glow: () => handSay('d')[1], when: () => dealt('D') },
    { at: by('P'), text: () => handSay('p')[0], look: 'pale flank', glow: () => handSay('p')[1], when: () => dealt('P') },
    ...(extra || [])
  ]); };
  function deal(name, done) { glide(desk().pads[name], 1, .5, value => { desk().pads[name] = value; }, { done: done }); }
  const TURNS = [
    { at: ['padE'], act: '下載：先拿一張空位牌', say: ['它們怎麼知道什麼時候該等？', '下載和播放是兩個程式，各做各的，要靠牌子。有幾個空位就有幾張空位牌，拿到牌才能放。'] },
    { at: ['slot0'], act: '把第1段放進去', say: ['有了這張牌，就一定有地方放', '牌拿走一張，別人就知道少了一個空位。'] },
    { at: ['padD'], act: '把牌翻面，交出去', say: ['放好了，怎麼讓播放知道？', '空位少了一個，片段多了一個，牌翻過來就是片段牌。'] },
    { at: ['padE', 'padF'], say: ['換播放了，它要先拿哪一種牌？', '播放要的是「有東西可以播」。'] },
    { at: ['padP'], act: '把牌翻回來，還回去', say: ['拿走以後，那個位子又空了', '牌翻回空位牌還回去，下載就知道有地方可以放。'] }
  ];
  const REACH = [1, 2, 3, 5, 6];
  const cards = {
    name: '牌子', camera: 'film',
    enter() {
      unlit();
      cardPlates();
      this.turn = guide.jump ? TURNS.length : 0;
      this.missed = false;
      layCards(TOUR, guide.jump ? 6 : 0, guide.jump ? null : { cards: 0, pads: { E: 1, F: 0, D: 1, P: 0 } });
      if (!guide.jump) fade('cards', 1, .7);
      guide.dims = [{ kind: 'area', points: () => (guide.busy || desk().cards < .95 || this.turn >= TURNS.length ? [] : TURNS[this.turn].at.map(name => gears().outline(name).map(app.scene.project))) }];
      this.say();
    },
    walk() { const pick = all('#acts .choice').find(node => node.textContent === '片段牌'); (pick || $('#acts .main')).click(); },
    say() {
      const from = this.turn ? REACH[this.turn - 2] || 0 : 0, to = this.turn ? REACH[this.turn - 1] : 0;
      guide.replay = this.turn ? () => { rewinding('再看一次'); rollTo(from, () => { watch('牌會怎麼走？'); wait(.5, () => rollTo(to, () => wait(.3, () => { guide.busy = false; this.say(); }), .8)); }, 1.6); } : null;
      if (this.turn >= TURNS.length) {
        tell('又變回3張空位牌', '一張牌不是代表空位，就是代表片段，從頭到尾都是3張。');
        free(next('要是牌拿光了呢？'));
        return;
      }
      const turn = TURNS[this.turn];
      if (turn.act) { tell(...turn.say); free({ text: turn.act, act: () => this.go() }); return; }
      if (this.missed) tell('拿空位牌，只知道有地方放', '播放要的是「有東西可以播」，再選一次。'); else tell(...turn.say);
      free({ choice: true, text: '空位牌', off: this.missed, act: () => this.choose('padE') }, { choice: true, text: '片段牌', act: () => this.choose('padF') });
    },
    choose(name) {
      if (guide.busy) return;
      if (name === 'padE') { this.missed = true; this.say(); return; }
      this.go();
    },
    go() {
      if (guide.busy) return;
      const turn = this.turn++, done = () => this.say();
      lock(['看牌會到哪裡', '牌先留在手上', '看牌會到哪裡', '拿到牌才拿走第1段', '看牌會到哪裡'][turn]);
      if (turn === 2) { deal('F'); perform([{ hold: .5 }, { to: 3, rate: .62, hold: .6 }, { act: () => deal('P'), hold: .7 }], done); return; }
      if (turn === 3) { perform([{ to: 4, rate: .85, hold: .5 }, { to: 5, rate: .85, hold: .5 }], done); return; }
      perform([{ to: REACH[turn], rate: turn === 4 ? .75 : .85, hold: .35 }], done);
    },
    fits(id) { const at = this.turn < TURNS.length && !guide.busy ? TURNS[this.turn].at : []; return at.includes(id) || (id === 'tray' && at.includes('slot0')); },
    touch(id) { if (!this.fits(id)) return; if (TURNS[this.turn].act) this.go(); else this.choose(id); },
    hover(id) { return this.fits(id); }
  };

  let bet = null;
  const FULL = TOUR + 'DDDD';
  const runOut = {
    name: '牌拿光了', camera: 'film', same: true,
    enter() {
      unlit();
      cardPlates([{ at: '@slot1', text: '空出來了', when: () => plain() && Boolean(this.hung) }]);
      this.hung = false;
      if (guide.jump && this.played) { this.moves = this.played; layCards(this.moves); this.after(); return; }
      this.begin();
    },
    begin() {
      this.moves = TOUR;
      this.stage = 'guess';
      guide.replay = null;
      layCards(this.moves);
      tell('都沒有人來拿走的話，可以連續放幾段？', '現在有3張空位牌，要拿到牌才能放。');
      const answer = value => () => { bet = value; this.fill(); };
      free({ choice: true, text: '2段', act: answer(2) }, { choice: true, text: '3段', act: answer(3) }, { choice: true, text: '一直放下去', act: answer(99) }, { quiet: true, text: '我自己按按看', act: () => this.alone() });
    },
    walk() { ($('#acts .main') || all('#acts .choice')[1]).click(); },
    fill() {
      this.moves = FULL;
      const steps = cardsOf(FULL), run = () => {
        hold();
        perform([{ hint: '看下載放到第幾段停下來', to: 9, rate: 1.7, hold: .15 }, { to: 12, rate: 2.5, hold: .1 }, { to: 15, rate: 3.2, hold: .25 }, { to: 16, rate: .8, hold: .9 }], () => {
          this.stage = 'full';
          guide.replay = () => { rewinding('看下載放到第幾段停下來'); rollTo(TOUR.length, () => wait(.4, run), 6); };
          tell((bet === 3 ? '猜對了，' : '') + '放了3段就停下來了', '空位牌拿光了，下載手上沒有牌，不能再放。');
          free({ text: '播放拿走一段看看', act: () => this.take() });
        });
      };
      desk().ops = scored(steps);
      run();
    },
    take() {
      this.moves = FULL + 'P';
      desk().ops = scored(cardsOf(this.moves));
      hold();
      perform([{ hint: '看看下載什麼時候才會動', to: 17, rate: 1.1, hold: .2 }, { to: 18, rate: .72, hold: .5 }], () => this.hang());
    },
    hang() {
      this.stage = 'hang';
      this.hung = true;
      shine(['slot1', 'padD', 'padP']);
      tell('有空位了，下載怎麼還不動？', '');
      free({ choice: true, text: '再等一下看看', act: () => this.linger() }, { choice: true, text: '把牌交出去', act: () => this.give() });
    },
    linger() {
      hold();
      const tick = n => ({ act: () => { ticks = n; app.scene.wake(); }, hold: 1 });
      perform([{ hint: '看看下載什麼時候才會動', hold: .4 }, tick(1), tick(2), tick(3)], () => {
        tell('位子早就空了，下載那邊還沒收到消息', '再等多久都一樣，要有人告訴它。');
        free({ text: '把牌交出去', act: () => this.give() });
      });
    },
    give() {
      ticks = 0;
      this.hung = false;
      shine(null);
      hold();
      perform(this.wake(18), () => { this.played = this.moves; this.after(); });
    },
    wake(at) { return [{ hint: '看看下載什麼時候才會動', to: at + 1, rate: .5, hold: 1.5 }, { to: at + 2, rate: .85, hold: .2 }, { to: at + 3, rate: 1.6, hold: .4 }]; },
    after() {
      this.stage = 'done';
      const from = this.moves.length ? cardsOf(this.moves).findIndex(step => step.wake) - 2 : 0, d = cardsOf(this.moves).find(step => step.wake).wake === 'd';
      guide.replay = () => { rewinding('誰把它叫醒的？'); rollTo(from, () => wait(.5, () => { hold(); perform([{ hint: '看看' + (d ? '下載' : '播放') + '什麼時候才會動', to: from + 2, rate: .9, hold: .9 }, ...this.wake(from + 2).map(beat => (d ? beat : Object.assign({}, beat, { hint: beat.hint && beat.hint.replace('下載', '播放') })))], () => this.after()); }), 2.4); };
      if (d) tell('播放一交出牌，下載就可以繼續了', '等的時候不用一直去問。真的電腦裡，被叫醒之後還要再排隊等CPU。');
      else tell('下載一交出牌，播放就可以繼續了', '等的時候不用一直去問。真的電腦裡，被叫醒之後還要再排隊等CPU。');
      free({ quiet: true, text: '我自己按按看', act: () => this.alone() }, d ? next('要是換播放在等呢？') : { text: '換下載在等呢？', act: () => this.begin() });
    },
    alone() {
      unlit();
      guide.dims = [];
      this.hung = false;
      this.moves = TOUR;
      this.wrong = 0;
      this.twice = {};
      guide.replay = null;
      layCards(this.moves);
      this.sayAlone();
    },
    sayAlone() {
      const last = desk().ops[desk().ops.length - 1], d = { choice: true, text: last.waits.d ? '下載在等' : '下載一段', act: () => this.press('D'), off: last.waits.d || last.loaded }, p = { choice: true, text: last.waits.p ? '播放在等' : '播放一段', act: () => this.press('P'), off: last.waits.p };
      if (last.waits.d) tellOnce('空位牌拿光了，下載只能等', '它手上沒有牌，不能放。讓播放做一段，看看會怎樣。');
      else if (last.waits.p) tellOnce('片段牌拿光了，播放只能等', '它手上沒有牌，不能拿。讓下載做一段，看看會怎樣。');
      else if (last.loaded) { tellOnce('10段都下載好了，兩邊都沒有等過', '再來一次，這次一直按同一個。'); free({ text: '再來一次', act: () => this.alone() }, skip); return; }
      else tellOnce('牌拿光了還想做，會怎麼樣？', this.wrong < 4 ? '按一次，它會自己拿牌、做事、交牌。' : '一直按同一個，它要的那種牌就會愈來愈少。');
      free(d, p, skip);
    },
    press(move) {
      if (guide.busy) return;
      const old = desk().ops.length, focus = move === 'D' ? 0 : 1, was = desk().ops[old - 1];
      this.moves += move;
      this.wrong++;
      const steps = cardsOf(this.moves), woke = steps.slice(old).findIndex(step => step.wake), stops = steps[steps.length - 1].kind === 'wait';
      desk().ops = scored(steps);
      this.twice[move] = (this.twice[move] || 0) + 1;
      const done = () => { if (woke >= 0) { this.played = this.moves; this.after(); return; } this.sayAlone(); refocus(focus); };
      if (woke >= 0) {
        const at = old + woke, d = was.waits.d;
        hold();
        perform([{ hint: '看看' + (d ? '下載' : '播放') + '什麼時候才會動', to: at, rate: 1.2, hold: .8 }, { to: at + 1, rate: .5, hold: 1.4 }, { to: steps.length, rate: 1.1, hold: .4 }], done);
        return;
      }
      lock();
      perform([{ to: steps.length, rate: stops ? .9 : Math.min(3, 1.4 + this.twice[move] * .4), hold: stops ? .5 : 0 }], done);
    }
  };

  const EMPTY = TOUR + 'P';
  const SAME = ['兩邊用的是同一套辦法', '拿得到牌就做，拿不到就等，所以不會蓋掉，也不會拿到空的。做完把牌交出去，對方就可以繼續。'];
  const reverse = {
    name: '換播放在等', camera: 'film', same: true,
    enter() {
      unlit();
      cardPlates();
      this.missed = false;
      if (guide.jump) { layCards(EMPTY + 'D'); this.after(); return; }
      layCards(EMPTY, TOUR.length);
      reserve(SAME, { text: '這種牌叫什麼？' });
      hold();
      perform([{ hint: '這次讓播放先做', hold: .9 }, { to: EMPTY.length, rate: .8, hold: .7 }], () => this.ask());
    },
    walk() { ($('#acts .main') || all('#acts .choice')[0]).click(); },
    ask() {
      if (this.missed) tell('播放自己就在等，手上沒有牌', '要有人先放一段進來，才有片段牌可以給它。');
      else tell('這次換播放在等，誰做完它才會動？', '暫存區是空的，沒有片段牌可以拿。');
      free({ choice: true, text: '下載', act: () => this.go() }, { choice: true, text: '播放', off: this.missed, act: () => { this.missed = true; this.ask(); } });
    },
    go() {
      desk().ops = scored(cardsOf(EMPTY + 'D'));
      hold();
      this.show(() => this.after());
    },
    show(done) { perform([{ hint: '看看播放什麼時候才會動', to: 9, rate: 1.9, hold: .5 }, { to: 10, rate: .6, hold: 1.2 }, { to: 12, rate: 1.4, hold: .4 }], done); },
    after() {
      guide.replay = () => { rewinding('誰把它叫醒的？'); rollTo(7, () => wait(.5, () => { hold(); this.show(() => this.after()); }), 2.6); };
      tell(...SAME);
      free(next('這種牌叫什麼？'));
    }
  };

  const named = {
    name: '號誌', camera: 'film', same: true,
    enter() {
      unlit();
      const word = (at, text, look) => ({ at: at, text: text, look: look, when: () => plain() && desk().cards > .9 });
      layCards(TOUR + 'D');
      label([word(by('E'), '還有幾個空位：2', 'low flank d'), word(by('F'), '有幾段可以播：1', 'low flank'), word(by('D'), '拿牌：wait', 'pale flank d'), word(by('P'), '交牌：signal', 'pale flank')]);
      tell('這種牌叫號誌（Semaphore）', '電腦裡沒有真的牌，是兩個數字，各記各的。wait是拿牌，signal是交牌。');
      free({ quiet: true, text: '再玩一次', act: () => { toStep(guide.index - 2); } }, next('要是一次斷線5秒呢？'));
    }
  };

  const outage = Object.assign(waiting({
    net: LONG_CUT, latest: 9, leap: 3, hint: '撐得過這5秒嗎？', slots: () => far.slots, chose: seconds => { far.start = seconds; },
    intro: () => [far.slots + '個位子，先存幾秒再播？', '目標一樣，途中都不轉圈，第' + play(LONG_CUT, 12, 1).end + '秒播完。'],
    beats: (run, step) => {
      const back = run.steps[11];
      if (!back || back.link !== 'down') return [];
      return [{ to: 11.5, rate: 1, hold: .2 }, { hint: '網路回來了，第' + back.got + '段還在下載', act: () => { step.stop = back; Object.assign(desk(), { spots: [11] }); app.scene.wake(); }, hold: 2.6 }, { act: () => { step.stop = null; }, hold: 0 }];
    },
    plates: step => [{ at: '@out', text: () => (step.stop && Number.isInteger(step.stop.play) ? '這是先存的第' + step.stop.play + '段' : '存的早就播完了'), look: 'low', when: () => Boolean(step.stop) && plain() }]
  }), {
    name: '一次斷5秒', camera: 'film', live: false,
    enter() {
      unlit();
      this.stop = null;
      if (!guide.jump || !far.start) { this.choose(); return; }
      const run = this.run(far.start);
      this.going = true;
      plates(this.reader());
      lay(run.steps, run.end, { net: LONG_CUT, slots: far.slots, known: RULER, seconds: run.end > 16 ? RULER : 16 });
      this.finish(run);
    },
    choose() {
      this.going = this.tail = null;
      this.picking = true;
      guide.replay = null;
      plates(this.reader());
      lay([], 0, { net: LONG_CUT, slots: far.slots, known: RULER });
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
      this.show(run);
      const slots = far.slots, start = far.start;
      const again = { quiet: true, text: '再試一次', act: () => this.begin() }, other = { text: '換幾個位子', act: () => this.choose() };
      if (run.stalls === 0 && run.end === 16) {
        far.solved = start;
        tell('撐過去了，途中一次都沒有轉圈', '斷5秒會播掉5段。網路回來那一秒，新的還在下載，又播掉1段，所以要先存6段。');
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
    lay(runs[1].steps, runs[1].end, { net: net, slots: 12, known: RULER, duel: 1 });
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
  const most = run => Math.max(...run.steps.map(step => step.count));
  const wider = {
    name: '位子再多', camera: 'film', same: true,
    enter() {
      unlit();
      const runs = [6, 12].map(slots => play(LONG_CUT, slots, 6));
      pairUp(LONG_CUT, runs, ['6個位子，先存6秒', '12個位子，先存6秒'], {
        watch: '多6個位子，會不會更早播完？',
        done: () => { tell('多了6個位子，結果一模一樣', '都是第' + runs[1].end + '秒播完，最多只存到' + most(runs[1]) + '段，多的用不到。要是下載或播放的快慢不一樣，需要幾段也會變。'); free(next('網路沒斷，只是很慢呢？')); }
      });
    }
  };

  const WAIT = SLOW.each, ENOUGH = 11;
  const crawl = (slots, start) => play(SLOW.net, slots, start, SLOW.each);
  let faster = null;
  const slowly = Object.assign({
    name: '網路很慢', camera: 'film',
    enter() {
      unlit();
      this.tail = null;
      const run = crawl(3, WAIT);
      plates(this.reader());
      const setup = { net: SLOW.net, each: SLOW.each, known: RULER, seconds: RULER };
      const done = () => {
        guide.replay = () => { this.unread(); rewinding('下載跟得上嗎？'); rollTo(0, () => wait(.4, go), 14); };
        this.tail = true;
        Object.assign(desk(), { brief: false, hum: '', pace: null });
        tell('途中轉圈' + run.stalls + '次，等了' + run.waited + '秒，第' + run.end + '秒播完', '每播一段就要等一段。換成12個位子，會不會比較順？');
        const answer = value => () => { faster = value; toStep(beside(1)); };
        free({ choice: true, text: '會', act: answer(true) }, { choice: true, text: '不會', act: answer(false) }, Object.assign(next('直接看'), { quiet: true }));
      };
      const go = () => {
        hold();
        Object.assign(desk(), { brief: true, pace: null });
        perform([
          { hint: '第1段要下載多久？', to: WAIT, rate: 1, hold: .4 },
          { hint: '下載跟得上嗎？', to: 6, rate: 1.05, hold: .3 },
          { act: () => { desk().hum = narrow() ? '播1秒，等1秒' : '播1秒，就要等1秒'; }, to: run.end, rate: 3.2, hold: .5 }
        ], done);
      };
      if (guide.jump) { lay(run.steps, run.end, setup); done(); return; }
      lay(run.steps, 0, setup);
      reserve(['途中轉圈9次，等了9秒，第21秒播完', '每播一段就要等一段。換成12個位子，會不會比較順？'], { choice: true, text: '會' }, { choice: true, text: '不會' }, { quiet: true, text: '直接看' });
      tell('要是網路沒斷，只是一直很慢呢？', '下載1段要2秒，可是影片1秒就播掉1段。');
      free({ text: '播播看', act: go });
    },
    walk() { ($('#acts .main') || $('#acts .choice')).click(); }
  }, readable);
  const useless = {
    name: '位子沒用', camera: 'film', same: true,
    enter() {
      unlit();
      const runs = [3, 12].map(slots => crawl(slots, WAIT));
      pairUp(SLOW.net, runs, ['3個位子', '12個位子'], {
        watch: '多9個位子，會不會比較順？',
        done: () => { tell((faster === false ? '猜對了，' : '') + '一模一樣，還是轉圈' + runs[1].stalls + '次', '最多只存了' + most(runs[1]) + '段，其他位子一直空著。位子是拿來存的，下載不會因此變快。'); free(next('那要怎樣才不會轉圈？')); }
      });
    }
  };
  const patient = {
    name: '先存夠', camera: 'film', same: true,
    enter() {
      unlit();
      const runs = [crawl(12, WAIT), crawl(12, ENOUGH)];
      pairUp(SLOW.net, runs, ['12個位子，先存' + WAIT + '秒', '12個位子，先存' + ENOUGH + '秒'], {
        watch: '等待會跑到哪裡？',
        done: () => { tell('先存' + ENOUGH + '秒，途中就一次都不轉了', '一樣第' + runs[1].end + '秒播完，只是先等完。影片只有10段，先存' + most(runs[1]) + '段就夠，所以至少要' + most(runs[1]) + '個位子。'); free(next('如果是直播呢？')); }
      });
    }
  };
  const endless = {
    name: '如果是直播', camera: 'film', same: true,
    enter() {
      unlit();
      pairUp(SLOW.net, [crawl(12, WAIT), crawl(12, ENOUGH)], ['12個位子，先存' + WAIT + '秒', '12個位子，先存' + ENOUGH + '秒'], {
        still: true,
        done: () => { tell('可是直播沒有結尾，先存再多也會用完', '下載一直比播放慢，存的遲早會播完。真的播放器會先把畫質調低，讓每一段變小、好下載。'); free(next('剛才這些東西叫什麼？')); }
      });
    }
  };

  const GROUPS = {
    two: { tab: '兩邊', at: [['@net', 'Producer', '生產者'], ['@screen', 'Consumer', '消費者']], say: ['下載是Producer，播放是Consumer', '一個一直做新的放進去，一個一直拿去用。'] },
    mid: { tab: '中間', at: [['@tray', 'Bounded Buffer', '有限的暫存區', 'low']], say: ['中間叫Bounded Buffer', 'Bounded是有限的意思。位子有限，所以滿了要等，空了也要等。'] },
    sum: { tab: '數量', at: [[by('E'), 'empty', '空位', 'low flank d'], [by('F'), 'full', '片段', 'low flank']], say: ['兩個Semaphore，各記各的數字', 'empty記還有幾個空位，full記有幾段可以播。桌上的牌是為了讓你看得到。'] },
    act: { tab: '拿和交', at: [[by('D'), 'wait()', '拿牌', 'pale flank d'], [by('P'), 'signal()', '交牌', 'pale flank']], say: ['拿牌叫wait()，交牌叫signal()', 'wait()把數字減1，不夠減就先停住。signal()把數字加1，有人在等就叫醒他。'] },
    key: { tab: '鎖', at: [['@net', '一個在放'], ['@screen', '一個在拿']], say: ['這裡沒有另外加鎖（Mutex）', '一個放、一個拿，位置分開，數量有Semaphore管。真的寫程式還要看資料怎麼存，不能只數人數。兩個下載同時要放，就要加鎖。'] }
  };
  const terms = {
    name: '生產者消費者', camera: 'film',
    enter() {
      unlit();
      app.done.stream = true;
      layCards(TOUR + 'DDdP', undefined);
      this.show(null);
    },
    walk() { $('#acts .main').click(); },
    show(key) {
      const on = () => plain() && desk().cards > .9, group = GROUPS[key];
      const word = ([at, text, plainWord, look]) => ({ at: at, text: (plainWord && !narrow() ? plainWord + ' ' : '') + text, look: look, when: on });
      if (group) { label(group.at.map(word)); tell(...group.say); } else {
        label([word(['@net', '生產者']), word(['@screen', '消費者'])]);
        tell('這叫生產者消費者問題', '下載一直做新的，是生產者。播放一直拿去用，是消費者。中間的位子有限，兩邊才要互相等。');
      }
      const book = { quiet: true, icon: 'book', open: Boolean(group), text: group ? '收起專有名詞' : '對照專有名詞', act: () => { this.show(group ? null : 'two'); $('#acts [aria-expanded]').focus({ preventScroll: true }); } };
      const tabs = group ? Object.keys(GROUPS).map(name => ({ choice: true, tab: true, text: GROUPS[name].tab, on: name === key, act: () => { this.show(name); refocus(Object.keys(GROUPS).indexOf(name)); } })) : [];
      free(...tabs, book, next('回到那支影片'));
    }
  };

  const ending = {
    name: '回到影片', camera: 'screen', travel: 1.8, same: true,
    enter() {
      unlit();
      label([]);
      if (table.state.mat > 0) table.away();
      const show = at => app.scene.setFilm({ n: at < 1 ? 9 : 10, part: at < 1 ? at : Math.min(1, at - 1), load: 10, wait: false });
      const done = () => {
        show(2);
        guide.replay = play;
        tell('下次影片轉圈圈，就知道它在等什麼', '一下子斷線，先存就撐得過。位子不夠，多給位子才有用。下載太慢，要先調低畫質。');
        free({ quiet: true, text: '從頭再玩', act: () => { guess = halt = mine = count = bet = faster = null; far = { slots: 3, start: null, solved: null }; choose.live = false; hands.played = runOut.played = null; toStep(0); } }, { choice: true, text: '回首頁', act: goHome }, { text: '自己出題玩', act: () => openLab('stream') });
      };
      const play = () => { hold(); watch('再看一次一開始那支影片'); show(0); glide(0, 2, 3.6, show, { delay: 1.2, curve: steady, done: () => wait(.8, done) }); };
      if (guide.jump || calm()) { done(); return; }
      play();
    }
  };

  const steps = [opening, reveal, hands, forced, first, choose, compare, moved, cards, runOut, reverse, named, outage, wider, slowly, useless, patient, endless, terms, ending];
  steps.steady = true;
  return steps;
}
