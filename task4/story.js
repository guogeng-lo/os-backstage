/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const FILM_NET = [1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0];
const LONG_CUT = [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1];
const span = list => (list.length > 2 && list[list.length - 1] - list[0] === list.length - 1 ? '第' + list[0] + '秒到第' + list[list.length - 1] + '秒' : list.map(second => '第' + second + '秒').join('和'));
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
  let answered = false;
  let mine = null;
  let count = null;
  let far = { slots: 3, start: null, solved: null };

  const scored = (steps, timed) => steps.map((step, i) => {
    const { lift, land, pick, turned, hold, stall } = gears().beats[timed ? 1 : 0], before = steps[i - 1], cues = [];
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
    Object.assign(desk(), { ops: scored(steps, !(more && more.net && !more.net.length)), at: at, slots: SLOTS, total: TOTAL, net: FILM_NET, each: 1, known: 0, seen: 0, seconds: 16, times: 1, spots: [], peek: -1, pace: null, brief: false, hum: '', swift: false, ghost: 1, knock: 0, pads: { E: 1, F: 1, D: 1, P: 1 } }, more);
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
    const rest = ((guide.settle || 0) - before) / 1000;
    guide.settle = 0;
    if (rest > .05) beats = beats[0].to === undefined ? [Object.assign({}, beats[0], { hold: Math.max(rest, beats[0].hold || 0) }), ...beats.slice(1)] : [{ hint: beats[0].hint, hold: rest }, ...beats];
    const go = i => {
      if (i === beats.length) { done(); return; }
      const beat = beats[i], after = () => wait(beat.hold || 0, () => go(i + 1));
      if (beat.hint) watch(beat.hint);
      if (beat.act) beat.act();
      if (beat.to === undefined) after(); else rollTo(beat.to, after, beat.rate);
    };
    go(0);
  }
  const tempo = (quick = 1.6, event = 1) => at => {
    const ops = desk().ops, k = Math.floor(at + 1e-6), news = step => step && (step.play === 'wait' || step.link === 'cut' || step.link === 'full');
    const speed = i => (news(ops[i]) ? event : news(ops[i + 1]) ? Math.min(quick, event * 1.35) : quick);
    return speed(k - 1) + (speed(k) - speed(k - 1)) * smoothstep(Math.min(1, (at - k) / .4));
  };
  const HALF = .47;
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
  let least = 0;
  function level(...cards) {
    if (guide.jump) return;
    const box = $('#guide'), ended = guide.ended, now = box.offsetHeight;
    guide.room = 0;
    box.style.minHeight = '';
    Object.assign(guide, { busy: false, replay: guide.step.mute ? null : () => {} });
    const heights = cards.map(([title, note, ...buttons]) => { tell(title, note); offer(...buttons); return box.offsetHeight; });
    const turn = guide.turns, most = Math.max(least, ...heights), grow = value => { if (guide.turns === turn) box.style.minHeight = value + 'px'; };
    Object.assign(guide, { ended: ended, replay: null });
    guide.settle = Math.abs(most - now) > 2 && !calm() ? before + 380 : 0;
    if (most <= now + 2) { grow(most); layout(); return; }
    guide.room = most;
    grow(now);
    layout();
    glide(now, most, .8, grow, { done: () => { guide.room = 0; } });
  }
  const refocus = index => { const button = all('#acts .choice')[index]; if (button && !button.disabled) button.focus({ preventScroll: true }); };

  const cramped = () => narrow() || short();
  const plain = () => desk().duel < .05 && !backing();
  const timed = () => desk().net.length > 0;
  function netSay() {
    const f = now();
    if (f.cut) return ['斷線了', true];
    if (f.blocked && !timed() && f.count < desk().slots) return ['有空位了', false];
    if (f.blocked && !timed() && !answered) return f.step && f.t < .4 ? ['下載', false] : [cramped() ? '第' + f.next + '段好了' : '第' + f.next + '段下載好了', false];
    if (f.blocked) return [timed() ? '沒有空位，在等' : cramped() ? '在等空位' : '下載在等空位', true];
    if (f.next === null) return [cramped() ? '下載完了' : '全部下載好了', false];
    return [desk().each > 1 ? (cramped() ? '1段要' : '下載1段要') + desk().each + '秒' : '下載', false];
  }
  function screenSay() {
    const f = now();
    if (desk().hum) return [desk().hum, false];
    if (f.stuck) return ['轉圈圈，等第' + ((f.shown || 0) + 1) + '段', true];
    if (!f.shown) return [squeezed() && narrow() ? '還沒播' : '還沒開始播', false];
    if (f.shown === desk().total && !f.step) return ['播完了', false];
    return [desk().brief ? '播放中' : '播第' + f.shown + '段', false];
  }
  const traySay = () => { const n = now().count; return n === 0 ? '暫存區是空的' : n === desk().slots ? n + '個位子都滿了' : '存了' + n + '段'; };
  const detail = () => plain() && !desk().brief;
  const by = name => () => '@' + (short() ? 'flank' : 'EF'.includes(name) ? 'low' : 'pad') + name;
  const tape = { at: '@tape', text: '播出來的順序', look: 'left tape', when: () => plain() && !desk().ops.slice(0, Math.ceil(desk().at)).some(step => step.play !== null) };
  const plates = (extra, hush) => label([
    { at: '@net', text: () => netSay()[0], glow: () => netSay()[1], when: plain },
    { at: '@screen', text: () => screenSay()[0], glow: () => screenSay()[1], when: plain },
    { at: () => (short() ? '@under' : '@tray'), text: traySay, look: 'low', when: () => detail() && !(hush && hush()) && !(cramped() && timed()) && !(short() && desk().ops.filter(step => step.play !== null).length > 6) },
    { at: '@take', text: '下一個播', look: 'aim take', when: () => detail() && !guide.step.showing && !(cramped() && (timed() || guide.step === forced)) && desk().slots <= 3 && now().count > 0 },
    ...(extra || [])
  ]);
  const skip = { quiet: true, text: '先跳過', act: () => toStep(beside(1)) };

  function twins(n) {
    const box = $('#twins');
    box.hidden = !n;
    box.replaceChildren();
    if (!n) return;
    const thumb = (image, name, [left, top, wide] = [0, 0, image.width]) => {
      const node = el('canvas', { width: 132, height: 88 });
      node.getContext('2d').drawImage(image, left, top, wide, wide / 1.5, 0, 0, 132, 88);
      return el('span', {}, node, el('i', {}, name));
    };
    const photo = table.stage.pages.art(5), part = [92, 188, 288], film = table.stage.stream.art(n);
    box.append(
      el('figure', {}, el('div', {}, thumb(photo, '記憶體', part), thumb(photo, 'SSD', part)), el('figcaption', {}, el('b', {}, '沒改過的照片'), 'SSD還有一份，再拿就好')),
      el('figure', {}, el('div', {}, thumb(film, '暫存區'), el('span', { class: 'none' }, el('u'), el('i', {}, '沒有'))), el('figcaption', {}, el('b', {}, '還沒播的第' + n + '段'), '這題丟了，不會再下載')));
  }

  function moment(second) {
    const step = desk().ops[second], slots = desk().slots;
    const screen = step.play === 'save' ? '還沒開始播，先存著' : step.play === 'wait' ? '在轉圈，等第' + (step.shown + 1) + '段' : '播第' + step.play + '段';
    const net = step.link === 'down' ? '下載第' + step.got + '段' : step.link === 'load' ? '第' + step.next + '段下載到一半，還放在下載那邊' : step.link === 'cut' ? '網路斷了，沒有下載' : step.link === 'full' ? '網路是通的，可是' + slots + '個位子都滿了，沒地方放' : TOTAL + '段都下載好了';
    return ['第' + (second + 1) + '秒：' + screen, net + '，暫存區' + (step.count ? '有' + step.count + '段' : '是空的') + '。'];
  }
  const TIP = '點下面任一秒，看看當時發生了什麼';
  const readable = {
    canRead() { return !guide.busy && plain() && desk().ruler > .5 && timed() && Boolean(this.tail); },
    reader(spot) {
      const said = () => moment(desk().peek), move = by => this.nudge(by);
      return [
        { at: spot || '@ruler', text: TIP, look: spot ? 'tip' : 'start tip', when: () => this.canRead() && desk().peek < 0, act: () => move(1), props: { role: 'slider', 'aria-label': TIP + '，左右鍵換一秒', 'aria-valuemin': 1, onkeydown: event => { const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key]; if (!by || !this.canRead()) return; event.preventDefault(); event.stopPropagation(); move(by); } } },
        { at: () => '@sec' + Math.max(0, desk().peek), text: () => (desk().peek < 0 ? '' : said()[0] + '，' + said()[1].slice(0, -1)), look: 'read', when: () => this.canRead() && desk().peek >= 0 }
      ];
    },
    nudge(by) { const at = desk().spots.length === 1 ? desk().spots[0] : -1; this.look(clamp(at < 0 ? 0 : at + by, 0, desk().ops.length - 1)); },
    secs() {
      if (!cramped()) return null;
      const go = (by, name) => el('button', { class: by > 0 ? 'on-right' : '', 'aria-label': name, title: name, onclick: () => this.nudge(by) }, icon('chevron'));
      return { node: el('span', { class: 'secs', role: 'group', 'aria-label': '一秒一秒看' }, go(-1, '上一秒'), el('span', { 'aria-hidden': 'true' }, '逐秒看'), go(1, '下一秒')) };
    },
    look(second) {
      if (!this.canRead()) return;
      this.told = 0;
      Object.assign(desk(), { spots: [second], peek: -1, seen: desk().ops.length });
      keepCard();
      glide(second, second + 1, .9, value => { desk().at = value; });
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
  const opening = {
    name: '又轉圈圈', camera: 'screen', travel: 1.6,
    enter() {
      unlit();
      label([]);
      if (table.state.mat > 0) table.away();
      const show = at => app.scene.setFilm({ n: at < 1 ? 1 : 2, part: at < 1 ? at : Math.min(1, at - 1), load: Math.min(2, 1 + at), wait: at >= 2 });
      const answer = value => () => { guess = value; toStep(guide.index + 1); };
      const card = ['影片又在轉圈圈了', '猜猜看，電腦現在在做什麼？', { choice: true, text: '壞掉了', act: answer('broken') }, { choice: true, text: '在等下一段', act: answer('wait') }, { quiet: true, text: '直接看答案', act: answer(null) }];
      const ask = () => { guide.replay = () => play(); tell(card[0], card[1]); free(...card.slice(2)); };
      level(card);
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
        { at: '@net', text: () => (narrow() ? '還在下載' : '第3段還在下載'), when: plain },
        { at: '@screen', text: () => screenSay()[0], look: 'hot', when: plain }
      ]);
      const done = () => {
        guide.replay = () => { hold(); watch('要播的第3段在哪裡？'); desk().at = 3.24; app.scene.wake(); wait(.8, run); };
        tell(card[0], card[1]);
        free(card[2]);
      };
      const card = [(guess === 'wait' ? '猜對了，' : '') + '這支影片沒有壞，它在等第3段', '影片是一段一段下載的，這一段還沒好，播放只能先停住。', next('我來試試看')];
      level(card);
      const run = () => rollTo(3.6, () => wait(.5, done), .3);
      if (guide.jump) { desk().at = 3.6; done(); return; }
      hold();
      watch('要播的第3段在哪裡？');
      wait(2.2, run);
    }
  };

  const START = ['put', 'get', 'put'];
  const hands = {
    name: '換你來等', camera: 'film',
    enter() {
      unlit();
      answered = this.packed = false;
      if (!guide.jump) { this.meet(); return; }
      if (!this.filled) { this.begin(); return; }
      this.ops = this.filled.slice();
      this.packed = true;
      this.stage(this.ops);
      tell(...this.crowded());
      free({ quiet: true, text: '再玩一次', act: () => this.begin() }, next('那要怎麼辦？'));
    },
    meet() {
      let shown = 0;
      this.fresh();
      lay(replayBuffer(this.ops, SLOTS, TOTAL).steps, 0, { net: [] });
      label([
        { at: '@net', text: () => (narrow() ? '下載：放進去' : '下載：負責放進去'), when: () => plain() && shown > 0 },
        { at: '@screen', text: () => (narrow() ? '播放：拿出來' : '播放：負責拿出來'), when: () => plain() && shown > 2 },
        { at: '@tray', text: '暫存區：先放在這裡', look: 'low', when: () => plain() && shown > 1 }
      ]);
      const done = () => { plates(); guide.replay = () => this.meet(); this.say(); };
      const meet = n => () => { shown = n; app.scene.wake(); };
      const both = [{ choice: true, text: '下載一段' }, { choice: true, text: '播放一段' }, skip];
      level(['先讓影片轉圈圈', '下載一次放一段進去，播放一次拿走一段。中間只有3個位子。', ...both], ['換成把3個位子都放滿', '剛才下載一放好，播放就自己動了。它怎麼知道的？先記著。', ...both], ['轉圈圈了，3個位子都是空的', '沒有下一段可以播，播放只能等。下載一段看看。', ...both]);
      hold();
      perform([{ hint: '跟著這一段影片走', act: meet(1), hold: .4 }, { to: .97, rate: .95 }, { act: meet(2), to: 1, rate: 1, hold: .75 }, { act: meet(3), to: 2, rate: .95, hold: .4 }, { to: 3, rate: 1.35, hold: .1 }], done);
    },
    fresh(seen) {
      this.ops = START.slice();
      this.seen = seen || { empty: false, full: false };
      this.wrong = 0;
      this.tried = {};
      this.last = null;
      guide.replay = null;
    },
    stage(ops) {
      const steps = replayBuffer(ops, SLOTS, TOTAL).steps;
      lay(steps, steps.length, { net: [] });
      plates();
    },
    begin(seen) {
      this.packed = false;
      this.fresh(seen);
      this.stage(this.ops);
      this.say();
    },
    crowded() { const last = desk().ops[desk().ops.length - 1]; return ['3個位子都滿了，第' + last.next + '段沒地方放', '第' + last.next + '段下載好了，停在外面。']; },
    goal() { return !this.seen.empty ? 'empty' : !this.seen.full ? 'full' : 'done'; },
    walk() {
      const last = desk().ops[desk().ops.length - 1], goal = this.goal(), main = $('#acts .main');
      if (main) main.click();
      else this.press(goal === 'empty' ? (last.playing === 'wait' ? 'put' : 'get') : last.blocked ? 'get' : 'put');
    },
    say() {
      const last = desk().ops[desk().ops.length - 1], goal = this.goal(), thirsty = last.playing === 'wait';
      const put = { choice: true, text: last.blocked ? '下載在等' : '下載一段', act: () => this.press('put'), off: last.blocked || last.loaded }, get = { choice: true, text: thirsty ? '播放在等' : '播放一段', act: () => this.press('get'), off: thirsty };
      if (goal === 'done') {
        const row = last.tray.filter(Boolean), mixed = row.some((n, i) => i > 0 && n < row[i - 1]), fresh = Math.max(...row);
        tellOnce('空了，播放要等。滿了，下載要等', mixed ? '第' + (fresh - SLOTS) + '段拿去播了，不用再留，位子才讓給第' + fresh + '段。格子繞回來用，還是照號碼播，下一個是第' + Math.min(...row) + '段。' : '在等的那一邊什麼都不用做，另一邊做完，它就自己接下去。');
        this.finished = this.ops.slice();
        free({ quiet: true, text: '再玩一次', act: () => this.begin() }, this.shown ? null : { quiet: true, text: '搬走會怎樣？', act: () => this.demo() }, next('真的下載一次看看'));
        return;
      }
      if (last.loaded) {
        const again = { text: '再來一次', act: () => this.begin(this.seen) }, leave = answered ? skip : { quiet: true, text: '換個情況：3個位子都滿了', act: skip.act }, way = goal === 'empty' ? '這次先一直播放，不要下載，看看會怎樣。' : '這次先一直下載，不要播放，把位子放滿。';
        if (last.ended) { tellOnce('10段都播完了，' + (goal === 'empty' ? '沒有轉圈圈' : '下載沒有停下來過'), way); free(again, leave); return; }
        tellOnce('10段都下載好了，後面不會再等了', '還有' + last.count + '段沒播，可以把它播完，或是重來一次。' + way);
        free(again, get, leave);
        return;
      }
      if (thirsty) tellOnce('轉圈圈了，3個位子都是空的', '沒有下一段可以播，播放只能等。下載一段看看。');
      else if (last.blocked) tellOnce('3個位子都滿了，第' + last.next + '段沒地方放', '下載只能等。播放一段看看。');
      else if (this.wrong >= 3) tellOnce(goal === 'empty' ? '先讓影片轉圈圈' : '換成把3個位子都放滿', goal === 'empty' ? (this.wrong < 6 ? '暫存區裡還有東西，影片就還有得播。' : '先不要下載，一直按「播放一段」。') : this.wrong < 6 ? '暫存區裡還有空位，下載就還放得進去。' : '先不要播放，一直按「下載一段」。');
      else if (goal === 'empty') tellOnce('先讓影片轉圈圈', this.last === 'full' ? '剛才播放一拿走，下載就自己動了。它怎麼知道的？先記著。' : '下載一次放一段進去，播放一次拿走一段。中間只有3個位子。');
      else tellOnce('換成把3個位子都放滿', this.last === 'empty' ? '剛才下載一放好，播放就自己動了。它怎麼知道的？先記著。' : '一直下載，不要播放，看看放滿了會怎樣。');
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
        if (last.blocked && !answered) { this.filled = this.ops.slice(); this.packed = true; this.tall = $('#guide').offsetHeight; this.turn = guide.turns; toStep(beside(1)); return; }
        this.say();
        refocus(focus);
      };
      const follows = steps.length > old + 1, news = last.playing === 'wait' || last.blocked, first = !this.tried[op];
      this.tried[op] = true;
      const stale = was.playing === 'wait' || was.blocked;
      lock(stale ? (op === 'put' ? '看看播放會不會自己動' : '看看下載會不會自己動') : '');
      if (follows) perform([{ to: old + 1, rate: 1.2, hold: .4 }, { to: steps.length, rate: 1.05, hold: .4 }], done);
      else perform([{ to: steps.length, rate: news ? 1.15 : first ? 1.2 : 1.35, hold: news ? .35 : 0 }], done);
    }
  };

  const PACKED = ['put', 'put', 'put', 'put'];
  const forced = Object.assign(Object.create(hands), {
    name: '不等會怎樣',
    enter() {
      unlit();
      if (guide.jump && this.finished) {
        answered = true;
        this.showing = false;
        this.ops = this.finished.slice();
        this.seen = { empty: true, full: true };
        this.stage(this.ops);
        this.say();
        return;
      }
      const kept = this.carried = hands.packed, tall = hands.turn === guide.turns ? hands.tall || 0 : 0;
      if (kept && !guide.jump && tall) $('#guide').style.minHeight = tall + 'px';
      least = kept && !guide.jump ? tall : 0;
      answered = this.shown = this.showing = false;
      this.fresh(kept ? hands.seen : { empty: true, full: false });
      this.ops = kept ? hands.ops.slice() : PACKED.slice();
      if (kept) plates(); else this.stage(this.ops);
      this.full = this.ops.slice();
      this.ask();
    },
    oldest() { const last = desk().ops[desk().ops.length - 1]; return last.tray[last.read]; },
    ask() {
      const next = desk().ops[desk().ops.length - 1].next, n = this.oldest(), known = Boolean(app.done.page);
      const card = [known ? '第3站滿了能搬走一個，這次呢？' : '位子都滿了，搬走第' + n + '段可以嗎？', !this.carried ? '換個情況：影片還沒開始播，3個位子就放滿了。第' + next + '段下載好了，停在外面。' : known ? '第' + next + '段沒地方放。最早放進來的是第' + n + '段。' : '它最早放進來。第' + next + '段下載好了，停在外面。', { choice: true, text: '可以，搬走', act: () => { answered = true; this.demo(true); } }, { choice: true, text: '不行，先等', act: () => { answered = true; this.wait(); } }, skip];
      level(card);
      least = hands.tall = 0;
      tell(card[0], card[1]);
      free(...card.slice(2));
    },
    walk() { if (answered) hands.walk.call(this); else all('#acts .choice')[0].click(); },
    wait() {
      tell('對，要等。第' + this.oldest() + '段還沒播，要留著', '能不能搬走，要看之後還用不用、拿掉還找不找得回來。');
      twins(this.oldest());
      app.scene.wake();
      free({ choice: true, text: '播放一段', act: () => { twins(); this.fit(); this.press('get'); } }, { quiet: true, text: '搬走會怎樣？', act: () => this.demo(true) });
    },
    fit() { level(this.again(), ['空了，播放要等。滿了，下載要等', '第10段拿去播了，不用再留，位子才讓給第10段。格子繞回來用，還是照號碼播，下一個是第10段。', { quiet: true, text: '再玩一次' }, this.shown ? null : { quiet: true, text: '搬走會怎樣？' }, { text: '真的下載一次看看' }]); },
    begin(seen) { twins(); this.showing = false; hands.begin.call(this, seen); },
    demo(at) {
      const ops = this.full.slice(0, -1), start = replayBuffer(ops, SLOTS, TOTAL).steps.length;
      const steps = replayBuffer([...ops, 'force', 'get', 'get', 'get'], SLOTS, TOTAL).steps, put = steps[start], lost = put.over, late = put.got, order = steps.slice(start + 1).map(step => step.play);
      const back = { ops: desk().ops, at: desk().at, words: () => (at ? this.resume() : this.say()) };
      const held = () => plain() && desk().at >= start + .98 && desk().at < start + 1.05 && desk().ghost > .5, end = steps.length;
      this.shown = this.showing = true;
      twins();
      plates([
        tape,
        { at: '@old' + put.to, text: '第' + lost + '段被蓋掉了', look: 'hot', when: held },
        { at: '@out', text: '現在應該播第' + lost + '段', look: 'hot low', when: () => plain() && guide.busy && now().shown === late && desk().at < start + 2.1 },
        { at: '@late', text: '順序錯了', look: 'hot', when: () => narrow() && plain() && desk().at >= end - .01 },
        { at: '@tape' + steps.filter(step => step.play !== null).length, text: '順序錯了', look: 'hot left past', when: () => !narrow() && plain() && desk().at >= end - .01 }
      ], cramped);
      const leave = { text: at ? '回到剛才，改成等' : '回到剛才', act: () => {
        twins();
        this.showing = false;
        this.fit();
        rewinding('先回到剛才');
        settleTo(() => Object.assign(desk(), { ops: back.ops, at: back.at, knock: 0, ghost: 1 }), () => { plates(); back.words(); });
      } };
      const card = ['還沒播的第' + lost + '段不見了，播成' + order.join('、'), '這是故意做錯的。能不能搬走，要看之後還用不用、拿掉還找不找得回來。'];
      const done = () => {
        guide.replay = () => { twins(); rewinding('第' + lost + '段會怎麼樣？'); settleTo(() => Object.assign(desk(), { at: start, knock: 1, ghost: 1 }), () => wait(.4, go)); };
        tell(...card);
        twins(lost);
        free(leave);
      };
      const go = () => {
        hold();
        perform([
          { hint: '第' + lost + '段會怎麼樣？', to: start + 1, rate: .72, hold: 2.3 },
          { hint: '播出來會是什麼順序？', act: () => fade('ghost', 0, .6), hold: .7 },
          { act: () => { desk().knock = 0; }, to: start + 2, rate: .8, hold: 1.5 },
          { to: end, rate: 1.1, hold: .5 }
        ], done);
      };
      twins(lost);
      level([...card, leave]);
      twins();
      Object.assign(desk(), { ops: scored(steps), at: start, knock: 1, ghost: 1 });
      if (guide.jump || calm()) { Object.assign(desk(), { at: end, knock: 0, ghost: 0 }); done(); return; }
      go();
    },
    resume() {
      const [title, note, ...buttons] = this.again();
      tell(title, note);
      free(...buttons);
      refocus(1);
    },
    again() { return [this.crowded()[0], '這次先等。播放一段，看看下載會不會動。', { choice: true, text: '下載在等', off: true }, { choice: true, text: '播放一段', act: () => this.press('get') }, skip]; }
  });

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
        tell('途中轉圈' + run.stalls + '次，等了' + run.waited + '秒，第' + run.end + '秒播完', '第一次等1秒，第二次等2秒，都是斷線後存的播完了。');
        free(this.secs(), next('換我決定什麼時候播'));
      };
      const tail = [
        { hint: '存的播完了，第3段還在下載', to: 3.35, rate: .62, hold: 1.1 },
        { to: 3.94, rate: .62 },
        { hint: '這一秒下載好，下一秒才能播', to: 4, rate: .5, hold: 1.8 },
        { hint: '後面還會不會轉圈？', act: () => { desk().pace = tempo(1.8, 1.2); }, to: run.end, rate: 1, hold: .3 },
        { act: () => fade('times', 1, .5), hold: .6 }
      ];
      const again = () => { hold(); desk().brief = true; desk().pace = null; perform([{ hint: '網路斷了，影片會馬上停嗎？', to: 3, rate: .9, hold: .5 }, { to: 3.04, rate: .7 }, ...tail], done); };
      const answer = value => () => {
        halt = value;
        shine(null);
        hold();
        desk().brief = true;
        perform([{ hint: value === false ? '猜對了，還有第2段可以播' : '沒有馬上停，還有第2段可以播', to: 3, rate: .7, hold: .6 }, { to: 3.04, rate: .7 }, ...tail], done);
      };
      const ask = () => {
        desk().brief = false;
        shine(['net', 'slot1', 'screen']);
        tell('網路斷了，影片會馬上停嗎？', '看看中間還有什麼。');
        free({ choice: true, text: '會', act: answer(true) }, { choice: true, text: '不會', act: answer(false) });
      };
      if (guide.jump) { lay(run.steps, run.end); done(); return; }
      lay(run.steps, 0, { times: 0 });
      const rule = ['真的播一次，不過網路中間會斷線', '這裡一秒算一步：1秒播1段，網路通的時候1秒下載1段。影片一共' + TOTAL + '段。'];
      level([...rule, { text: '按下去就播' }], ['網路斷了，影片會馬上停嗎？', '看看中間還有什麼。', { choice: true, text: '會' }, { choice: true, text: '不會' }], ['途中轉圈2次，等了3秒，第14秒播完', '第一次等1秒，第二次等2秒，都是斷線後存的播完了。', this.secs(), { text: '換我決定什麼時候播' }]);
      tell(...rule);
      free({ text: '按下去就播', act: () => { hold(); desk().brief = true; perform([{ hint: '先播到第一次斷線', to: 2.04, rate: 1, hold: .5 }], ask); } });
    },
    walk() { ($('#acts .main') || all('#acts .choice')[1]).click(); }
  }, readable);

  const waiting = plan => Object.assign({
    run(start) { return play(plan.net, plan.slots(), start); },
    notes() { return plan.plates ? plan.plates(this) : []; },
    begin() {
      keepCard();
      guide.reel = null;
      guide.replay = null;
      this.tail = null;
      this.saved = 0;
      this.going = false;
      plates([...this.reader(), ...this.notes()]);
      lay(simulateBuffer({ net: plan.net, total: TOTAL, slots: plan.slots(), start: 20 }).steps, 0, { net: plan.net, slots: plan.slots(), known: RULER });
      if (plan.tall) level(...plan.tall(this));
      if (this.live) { this.clock(); return; }
      tell(...plan.intro());
      free({ choice: true, text: '先等1秒', act: () => this.more(1) }, plan.leap ? { choice: true, text: '先等' + plan.leap + '秒', act: () => this.more(plan.leap) } : null, plan.other ? plan.other(this) : calm() || !plan.clock ? null : { quiet: true, text: '改成時間自己走', act: () => { this.live = true; this.begin(); } });
    },
    more(by) {
      this.saved = Math.min(plan.latest, this.saved + by);
      hold();
      const full = desk().ops[this.saved - 1].link === 'full';
      watch(by > 1 ? '這幾秒有沒有下載到？' : '下載到了嗎？');
      rollTo(this.saved, () => wait(full ? .5 : 0, () => this.ask()), by > 1 ? 1.4 : full ? .9 : 1.2);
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
      guide.asking = true;
      watch('注意還存著幾段，決定什麼時候開始播');
      offer({ text: '現在開始播', act: () => this.start() }, { quiet: true, text: '重來，一秒一秒等', act: () => { this.live = false; this.begin(); } });
      rollTo(plan.latest, () => { this.saved = plan.latest; this.start(); }, .9);
    },
    start() {
      if (this.going) return;
      this.going = true;
      this.saved = clamp(Math.ceil(desk().at - 1e-6), 1, plan.latest);
      plan.chose(this.saved);
      const run = this.run(this.saved);
      desk().ops = scored(run.steps, true);
      this.play(run);
    },
    play(run) {
      hold();
      this.unread();
      Object.assign(desk(), { brief: true, pace: tempo() });
      long(run.end);
      const rest = () => { Object.assign(desk(), { spots: [], brief: true, pace: tempo() }); };
      const beats = plan.beats ? plan.beats(run, this) : [];
      perform([...(beats.length && beats[0].hint ? [] : [{ hint: plan.hint, hold: .2 }]), ...beats, { hint: beats.length ? '後面呢？' : null, act: rest, to: run.end, rate: 1, hold: .5 }], () => { Object.assign(desk(), { brief: false, pace: null }); this.stop = null; this.finish(run); });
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
    net: FILM_NET, latest: 8, clock: true, tall: step => [['等久一點，反而又轉圈了', '第5秒到第8秒網路是通的，可是沒地方放，少下載了1段，後面就接不上。第16秒才播完。', step.secs(), { text: '再試一次' }, { quiet: true, text: '等3秒、4秒、5秒差在哪裡？' }]], hint: '途中會不會轉圈圈？', slots: () => SLOTS, chose: seconds => { mine = seconds; },
    intro: () => ['同一段網路再來一次，先等幾秒再播？', '目標：途中都不轉圈，也不要比剛才的第' + best + '秒晚播完。尺上標了哪幾秒會斷線。'],
    beats: (run, step) => {
      const why = explainBuffer(run);
      if (!run.stalls || !why.lost.length) return [];
      return [{ to: why.stall - 1 + HALF, rate: 1, hold: .3 }, { hint: span(why.lost) + (why.lost.length > 1 ? '，' : '') + '少下載' + why.lost.length + '段，現在接不上', act: () => { step.stop = why; desk().spots = [why.lost[0] - 1, why.stall - 1]; app.scene.wake(); }, hold: 2.6 }, { act: () => { step.stop = null; }, hold: 0 }];
    },
    plates: step => [
      { at: () => '@sec' + (step.stop ? step.stop.lost[0] - 1 : 0), text: () => (step.stop && step.stop.lost.length > 1 ? '從這裡開始，有' + step.stop.lost.length + '秒沒有下載到' : '這1秒沒有下載到'), look: 'hot', when: () => Boolean(step.stop) && plain() },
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
      const why = this.show(run), again = { text: '再試一次', act: () => this.begin() }, more = next('等3秒、4秒、5秒差在哪裡？');
      if (run.stalls === 0 && run.end === best) {
        tell('途中一次都沒有轉圈，第' + run.end + '秒播完', '先等' + mine + '秒，剛好存滿3段。是算好的，還是猜中的？');
        free(this.secs(), Object.assign(again, { quiet: true }), more);
        return;
      }
      if (why.lost.length) tell('等久一點，反而又轉圈了', span(why.lost) + '網路是通的，可是沒地方放，少下載了' + why.lost.length + '段，後面就接不上。第' + run.end + '秒才播完。');
      else tell('途中轉圈' + run.stalls + '次，等了' + run.waited + '秒', '先等' + mine + '秒，只存到' + run.steps[mine - 1].count + '段。後面斷線的時候用完了，下一段來不及接上。');
      free(this.secs(), again, Object.assign(more, { quiet: true }));
    }
  });

  const compare = Object.assign({}, readable, {
    name: '差在哪裡', camera: 'film', same: true, pick: 3,
    enter() {
      unlit();
      if (!guide.jump) this.pick = 3;
      plates([
        { at: '@ruler', text: () => this.facts(), look: 'pale start', when: () => plain() && this.told === 2 && !squat() },
        { at: '@sec4', text: '這1秒本來可以多下載1段', look: 'hot', when: () => plain() && this.told === 1 },
        ...this.reader('@sec12')
      ], () => this.told === 2);
      const run = film(this.pick);
      lay(run.steps, 0, { known: RULER, seen: run.end, seconds: run.end > 16 ? RULER : 16 });
      this.show(this.pick, guide.jump);
    },
    facts() {
      const run = film(this.pick);
      return '先等' + this.pick + '秒，存了' + run.steps[this.pick - 1].count + '段，途中等' + run.waited + '秒，第' + run.end + '秒播完';
    },
    tabs() {
      return [3, 4, 5].map(seconds => ({ choice: true, tab: true, text: (cramped() ? '' : '先等') + seconds + '秒', on: seconds === this.pick, act: () => this.show(seconds) }));
    },
    show(seconds, quick) {
      const run = film(seconds), why = explainBuffer(run);
      this.pick = seconds;
      this.told = 0;
      this.tail = null;
      Object.assign(desk(), { ops: scored(run.steps, true), known: RULER, seen: run.end, spots: [], peek: -1, pace: null });
      long(run.end);
      const texts = {
        3: ['先等3秒：差1段', '第' + why.stall + '秒要播第' + why.missing + '段，可是它這一秒還在下載，下一秒才能播。'],
        4: ['先等4秒：剛好接上', '第12秒播第8段，第9段也在這一秒下載好。換一段網路，答案就不一定是4秒。'],
        5: ['先等5秒：有1秒沒有用到', '第10段本來第13秒會下載好，變成第15秒，就接不上了。']
      };
      const moment = seconds === 5 ? 4 : 11;
      const finish = () => {
        guide.replay = () => this.show(seconds);
        desk().spots = seconds === 5 ? [4, why.stall - 1] : [moment];
        this.told = 2;
        this.tail = true;
        tell(...texts[seconds]);
        $('#note').dataset.brief = this.facts().replace(/^先等\d+秒，/, '') + '。';
        free(this.secs(), ...this.tabs(), next('等待跑去哪裡了？'));
      };
      if (!quick) level(...[3, 4, 5].map(n => [...texts[n], this.secs(), ...this.tabs(), { text: '等待跑去哪裡了？' }]));
      if (quick || calm()) { desk().at = (seconds === 5 ? why.stall - 1 : moment) + HALF; finish(); return; }
      hold();
      desk().spots = [moment];
      desk().at = moment;
      if (seconds !== 5) { perform([{ hint: '第12秒，有沒有東西可以播？', hold: 1 }, { to: moment + HALF, rate: .5, hold: 1 }], finish); return; }
      perform([
        { hint: '第5秒，下載在做什麼？', hold: .9 },
        { to: moment + HALF, rate: .5 },
        { act: () => { this.told = 1; app.scene.wake(); }, hold: 2.2 },
        { hint: '少下載那1段，後來怎麼了？', act: () => { this.told = 0; Object.assign(desk(), { spots: [4, why.stall - 1], at: why.stall - 1 }); }, to: why.stall - 1 + HALF, rate: .5, hold: 1.6 }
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
        { at: '@tail0,13', text: () => (innerWidth < 340 ? '14秒播完' : '第14秒播完'), look: 'hot side beside', when: () => ready() && (desk().morph < .01 || desk().morph > .98) },
        { at: '@tail1,13', text: () => (innerWidth < 340 ? '14秒播完' : '第14秒播完'), look: 'hot side beside', when: () => ready() && desk().morph > .98 }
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
      level(['開始前等1秒，途中等3秒，一共4秒', '那先等4秒的那一次呢？把這4塊都搬到最前面看看。', { text: '把等待都搬到最前面' }], ['等待沒有不見，只是搬到最前面', '兩次都等了4秒，也都在第14秒播完。先等完，看起來就一路順順的。', { text: '它們怎麼知道什麼時候該等？' }]);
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
    { at: ['padE'], act: '下載：先拿一張空位牌', say: ['它們各做各的，靠牌子知道什麼時候該等', '一開始有3個空位，所以先準備3張空位牌。下載要先拿到一張，才能用一個位子。'] },
    { at: ['slot0'], act: '把第1段放進去', say: ['拿到牌，就一定有地方放', '看起來還有3個空格，空位牌卻只剩2張。有一格已經先留給它了。'] },
    { at: ['padD'], act: '把牌翻面，交出去', say: ['放好了，怎麼讓播放知道？', '這一面代表可以放，翻過來就代表可以拿。交到那一堆，播放就看得到。'] },
    { at: ['padE', 'padF'], say: ['換播放了，它要先拿哪一種牌？', '播放現在要做的，是拿一段影片來播。'] },
    { at: ['padP'], act: '把牌翻回來，還回去', say: ['拿走以後，那個位子又空了', '可是空位牌還在播放手上。還回去，下載才知道有地方可以放。'] }
  ];
  const BACK = ['又變回3張空位牌', '牌沒有變多，也沒有變少，只是翻面、換人拿。'];
  const MISSED = ['空位牌是在找地方放東西', '播放要找的，是已經放好的影片。再選一次。'];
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
      const pair = [{ choice: true, text: '空位牌' }, { choice: true, text: '片段牌' }];
      if (this.turn === 0) level(...TURNS.map(turn => [...turn.say, ...(turn.act ? [{ text: turn.act }] : pair)]), [...MISSED, ...pair], [...BACK, { text: '要是牌拿光了呢？' }]);
      const from = this.turn ? REACH[this.turn - 2] || 0 : 0, to = this.turn ? REACH[this.turn - 1] : 0;
      guide.replay = this.turn ? () => { rewinding('再看一次'); rollTo(from, () => { watch('牌會怎麼走？'); wait(.5, () => rollTo(to, () => wait(.3, () => { guide.busy = false; this.say(); }), .8)); }, 1.6); } : null;
      if (this.turn >= TURNS.length) {
        tell(...BACK);
        free(next('要是牌拿光了呢？'));
        return;
      }
      const turn = TURNS[this.turn];
      if (turn.act) { tell(...turn.say); free({ text: turn.act, act: () => this.go() }); return; }
      tell(...(this.missed ? MISSED : turn.say));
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
      if (turn === 2) { deal('F'); perform([{ hold: .4 }, { to: 3, rate: .7, hold: .35 }, { act: () => deal('P'), hold: .5 }], done); return; }
      if (turn === 3) { perform([{ to: 4, rate: 1.3, hold: .4 }, { to: 5, rate: .95, hold: .35 }], done); return; }
      perform([{ to: REACH[turn], rate: turn === 4 ? 1.1 : .85, hold: .3 }], done);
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
      $('#guide').style.minHeight = '';
      tell('都沒有人來拿走的話，可以連續放幾段？', '現在有3張空位牌，要拿到牌才能放。');
      const answer = value => () => { bet = value; this.fill(); };
      free({ choice: true, text: '2段', act: answer(2) }, { choice: true, text: '3段', act: answer(3) }, { choice: true, text: '一直放下去', act: answer(99) }, { quiet: true, text: '我自己按按看', act: () => this.alone(() => this.begin()) });
    },
    walk() { ($('#acts .main') || all('#acts .choice')[1]).click(); },
    fill() {
      this.moves = FULL;
      const steps = cardsOf(FULL), run = () => {
        hold();
        perform([{ hint: '看下載放到第幾段停下來', to: 9, rate: 1.8, hold: .1 }, { to: 12, rate: 2.3 }, { to: 15, rate: 2.7, hold: .2 }, { to: 16, rate: .85, hold: .6 }], () => {
          this.stage = 'full';
          guide.replay = () => { rewinding('看下載放到第幾段停下來'); rollTo(TOUR.length, () => wait(.4, run), 6); };
          tell(...full);
          free({ text: '播放拿走一段看看', act: () => this.take() });
        });
      };
      const full = [(bet === 3 ? '猜對了，' : '') + '放了3段就停下來了', '空位牌拿光了，下載手上沒有牌，不能再放。'];
      level([...full, { text: '播放拿走一段看看' }]);
      desk().ops = scored(steps);
      run();
    },
    take() {
      this.moves = FULL + 'P';
      desk().ops = scored(cardsOf(this.moves));
      level(['有空位了，下載怎麼還不動？', '', { choice: true, text: '再等一下看看' }, { choice: true, text: '把牌交出去' }], ['位子早就空了，下載那邊還沒收到消息', '再等多久都一樣，要有人告訴它。', { text: '把牌交出去' }], [...this.lesson('d'), { quiet: true, text: '我自己按按看' }, { text: '要是換播放在等呢？' }]);
      hold();
      perform([{ hint: '看看下載什麼時候才會動', to: 17, rate: 1.3, hold: .1 }, { to: 18, rate: .85, hold: .4 }], () => this.hang());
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
    wake(at) { return [{ hint: '看看下載什麼時候才會動', to: at + 1, rate: .5, hold: 1.2 }, { to: at + 2, rate: 1.3, hold: .1 }, { to: at + 3, rate: 1.7, hold: .2 }]; },
    lesson(who) { return [who === 'd' ? '播放一交出牌，下載就可以繼續了' : '下載一交出牌，播放就可以繼續了', '拿不到牌就等待（Waiting），不用一直問。真的電腦裡，被叫醒只是就緒（Ready），還要像第1站那樣排隊等CPU。']; },
    after() {
      this.stage = 'done';
      const from = this.moves.length ? cardsOf(this.moves).findIndex(step => step.wake) - 2 : 0, d = cardsOf(this.moves).find(step => step.wake).wake === 'd';
      guide.replay = () => { rewinding('誰把它叫醒的？'); rollTo(from, () => wait(.5, () => { hold(); perform([{ hint: '看看' + (d ? '下載' : '播放') + '什麼時候才會動', to: from + 2, rate: .9, hold: .9 }, ...this.wake(from + 2).map(beat => (d ? beat : Object.assign({}, beat, { hint: beat.hint && beat.hint.replace('下載', '播放') })))], () => this.after()); }), 2.4); };
      tell(...this.lesson(d ? 'd' : 'p'));
      this.met = Object.assign({}, this.met, d ? { d: true } : { p: true });
      const on = d ? next('要是換播放在等呢？') : this.met.d ? { text: '這種牌叫什麼？', act: () => toStep(guide.steps.indexOf(named)) } : { text: '換下載在等呢？', act: () => this.begin() };
      free({ quiet: true, text: '我自己按按看', act: () => { const moves = this.moves; this.alone(() => { this.moves = moves; layCards(moves); this.after(); }); } }, on);
    },
    alone(back) {
      if (back) this.back = back;
      unlit();
      guide.dims = [];
      this.hung = false;
      this.moves = TOUR;
      this.wrong = 0;
      this.twice = {};
      layCards(this.moves);
      const both = [{ choice: true, text: '下載一段' }, { choice: true, text: '播放一段' }, { quiet: true, text: '回到剛才' }];
      level(['空位牌拿光了，下載只能等', '它手上沒有牌，不能放。讓播放做一段，看看會怎樣。', ...both], ['牌拿光了還想做，會怎麼樣？', '一直按同一個，它要的那種牌就會愈來愈少。', ...both], ['10段都下載好了，兩邊都沒有等過', '還有3段沒播，可以把它播完。再來一次的話，一直按同一個。', { text: '再來一次' }, both[1], both[2]], [...this.lesson('d'), { quiet: true, text: '我自己按按看' }, { text: '要是換播放在等呢？' }]);
      this.sayAlone();
    },
    sayAlone() {
      const last = desk().ops[desk().ops.length - 1], leave = { quiet: true, text: '回到剛才', act: () => { unlit(); cardPlates([{ at: '@slot1', text: '空出來了', when: () => plain() && Boolean(this.hung) }]); this.back(); } };
      const d = { choice: true, text: last.waits.d ? '下載在等' : '下載一段', act: () => this.press('D'), off: last.waits.d || last.loaded }, p = { choice: true, text: last.waits.p ? '播放在等' : '播放一段', act: () => this.press('P'), off: last.waits.p };
      if (last.waits.d) tellOnce('空位牌拿光了，下載只能等', '它手上沒有牌，不能放。讓播放做一段，看看會怎樣。');
      else if (last.waits.p) tellOnce('片段牌拿光了，播放只能等', '它手上沒有牌，不能拿。讓下載做一段，看看會怎樣。');
      else if (last.loaded) {
        const again = { text: '再來一次', act: () => this.alone() };
        if (last.ended) { tellOnce('10段都播完了，兩邊都沒有等過', '空位牌又是3張。再來一次，這次一直按同一個。'); free(again, leave); return; }
        tellOnce('10段都下載好了，兩邊都沒有等過', '還有' + last.count + '段沒播，可以把它播完。再來一次的話，一直按同一個。');
        free(again, p, leave);
        return;
      } else tellOnce('牌拿光了還想做，會怎麼樣？', this.wrong < 4 ? '按一次，它會自己拿牌、做事、交牌。' : '一直按同一個，它要的那種牌就會愈來愈少。');
      free(d, p, leave);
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
      perform([{ to: steps.length, rate: stops ? .9 : Math.min(2, 1.1 + this.twice[move] * .3), hold: stops ? .5 : 0 }], done);
    }
  };

  const EMPTY = TOUR + 'P';
  const SAME = ['兩邊用的是同一套辦法', '拿得到牌就做，拿不到就等，所以不會蓋掉，也不會拿到空的。做完把牌交出去，對方就可以繼續。'];
  const ASK = ['這次換播放在等，誰做完它才會動？', '暫存區是空的，沒有片段牌可以拿。'], OWN = ['播放自己就在等，手上沒有牌', '要有人先放一段進來，才有片段牌可以給它。'];
  const reverse = {
    name: '換播放在等', camera: 'film', same: true,
    enter() {
      unlit();
      cardPlates();
      this.missed = false;
      if (guide.jump) { layCards(EMPTY + 'D'); this.after(); return; }
      settleTo(() => layCards(EMPTY, TOUR.length));
      level([...ASK, { choice: true, text: '下載' }, { choice: true, text: '播放' }], [...OWN, { choice: true, text: '下載' }, { choice: true, text: '播放' }]);
      hold();
      perform([{ hint: '這次讓播放先做', hold: 1 }, { to: EMPTY.length, rate: 1, hold: .5 }], () => this.ask());
    },
    walk() { ($('#acts .main') || all('#acts .choice')[0]).click(); },
    ask() {
      tell(...(this.missed ? OWN : ASK));
      free({ choice: true, text: '下載', act: () => this.go() }, { choice: true, text: '播放', off: this.missed, act: () => { this.missed = true; this.ask(); } });
    },
    go() {
      desk().ops = scored(cardsOf(EMPTY + 'D'));
      level([...SAME, { text: '這種牌叫什麼？' }]);
      hold();
      this.show(() => this.after());
    },
    show(done) { perform([{ hint: '看看播放什麼時候才會動', to: 9, rate: 1.7, hold: .3 }, { to: 10, rate: .7, hold: 1 }, { to: 12, rate: 1.5, hold: .2 }], done); },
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
      label([word(by('E'), '可以拿的空位：2', 'low flank d'), word(by('F'), '可以拿的片段：1', 'low flank'), word(by('D'), '拿牌：wait', 'pale flank d'), word(by('P'), '交牌：signal', 'pale flank')]);
      tell('這種牌叫號誌（Semaphore）', '電腦裡沒有真的牌，是兩個分開的數字，各記各的。wait是拿牌，signal是交牌。');
      free({ quiet: true, text: '再玩一次', act: () => { toStep(guide.index - 2); } }, next('要是一次斷線5秒呢？'));
    }
  };

  const LEAD = 6;
  const outage = Object.assign(waiting({
    net: LONG_CUT, latest: 9, leap: 3, hint: '撐得過這5秒嗎？', slots: () => far.slots, chose: seconds => { far.start = seconds; },
    intro: () => [far.slots + '個位子，先等幾秒再播？', '目標一樣，途中都不轉圈，第' + play(LONG_CUT, 12, 1).end + '秒播完。'],
    tall: step => [step.card(play(LONG_CUT, far.slots, LEAD), LEAD)], other: step => ({ quiet: true, text: '換幾個位子', act: () => step.choose() }),
    beats: (run, step) => {
      const back = run.steps[11], first = run.steps.findIndex(one => one.play !== 'save');
      const store = desk().at < first ? [{ hint: '先等' + first + '秒，看放得下幾段', act: () => { desk().pace = tempo(1.8, 1.2); }, to: first, rate: 1, hold: .5 }, { hint: '撐得過這5秒嗎？', act: () => { desk().pace = tempo(1.8, 1.2); } }] : [];
      if (!back || back.link !== 'down') return store;
      return [...store, { to: 11 + HALF, rate: 1, hold: .2 }, { hint: '網路回來了，可是第' + back.got + '段還在下載', act: () => { step.stop = back; Object.assign(desk(), { spots: [11] }); app.scene.wake(); }, hold: 2.6 }, { act: () => { step.stop = null; }, hold: 0 }];
    },
    plates: step => [{ at: '@out', text: () => (!step.stop || !Number.isInteger(step.stop.play) ? '存的早就播完了' : step.stop.count === 1 ? '先存的最後1段' : '這是先存的第' + step.stop.play + '段'), look: 'low', when: () => Boolean(step.stop) && plain() }]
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
      lay([], 0, { net: LONG_CUT, slots: SLOTS, known: RULER });
      $('#guide').style.minHeight = '';
      tell('這次會斷5秒，原本3個位子夠嗎？', '第7秒到第11秒都沒有網路。都先等' + LEAD + '秒，看哪一種撐得過。');
      free(...[[3, '3個就夠'], [6, '換成6個'], [12, '換成12個']].map(([slots, text]) => ({ choice: true, text: text, act: () => this.demo(slots) })), skip);
    },
    demo(slots) {
      far.slots = slots;
      this.picking = false;
      const run = this.run(LEAD);
      this.saved = LEAD;
      this.going = true;
      far.start = LEAD;
      plates([...this.reader(), ...this.notes()]);
      lay(run.steps, 0, { net: LONG_CUT, slots: slots, known: RULER });
      level(this.card(run, LEAD));
      this.play(run);
    },
    walk() {
      if (this.going) $('#acts .main').click();
      else if (this.picking) all('#acts .choice')[1].click();
      else if (this.saved < 6) this.more(3);
      else this.start();
    },
    card(run, start) {
      const slots = far.slots, again = { quiet: true, text: '改等幾秒', act: () => { this.picking = false; this.begin(); } }, other = { quiet: true, text: '換幾個位子', act: () => this.choose() };
      const straight = Object.assign(next('直接看6個和12個'), { quiet: true }), first = item => Object.assign(item, { quiet: false });
      const kept = explainWait(run), crowded = span(kept.full) + '有網路，可是' + slots + '個位子都滿了，沒地方放';
      if (run.stalls === 0 && run.end === 16) return ['撐過去了，途中一次都沒有轉圈', '斷線時用了5段。網路剛恢復，第7段還沒下載好，所以還要多準備1段。想在第7秒開始播，又一路播完，這次就得先存6段。', this.secs(), again, next(slots === 12 ? '只給6個位子夠不夠？' : '給12個位子會更好嗎？')];
      if (run.stalls === 0 && slots === 3) return ['原來3個位子也能不轉圈，只是要更晚開始播', '第' + (start + 1) + '秒才開始播，手上' + kept.had + '段剛好撐到新的下載好。前面' + span(kept.full) + '都沒地方放，後面又斷線，所以第' + run.end + '秒才播完，比先等' + kept.since + '秒晚' + (run.end - this.run(kept.since).end) + '秒。', this.secs(), first(again), other, straight];
      if (run.stalls === 0) return ['途中沒有轉圈，可是第' + run.end + '秒才播完', (kept.full.length ? crowded + '，後面又斷線。' : '第' + kept.cut[0] + '秒開始斷線。') + '你多等了' + kept.extra + '秒，手上還是' + kept.had + '段，比先等' + kept.since + '秒晚' + (run.end - this.run(kept.since).end) + '秒播完。', this.secs(), first(again), other, straight];
      const cut = run.steps.filter(step => step.link === 'cut').map(step => step.second), early = start < cut[0], from = early ? cut[0] : start + 1, hand = run.steps[from - 2].count, left = cut.filter(second => second >= from).length;
      const why = (kept.full.length ? crowded + '。' : '') + (early ? '斷線前' : '開始播的時候') + (kept.full.length ? '手上還是' : '手上有') + hand + '段，網路' + (early ? '' : '還') + '要斷' + left + '秒，' + (hand < left ? '不夠播。' : '剛好用完，可是網路剛恢復，新的還沒下載好。');
      if (slots === 3 && early) return ['3個位子，先等' + start + '秒，途中等了' + run.waited + '秒', why + (kept.full.length ? '' : hand === slots ? '3個位子已經放滿，再等也放不下更多。' : '晚一點開始播，能多存一點。'), this.secs(), again, first(other), straight];
      return ['途中轉圈' + run.stalls + '次，等了' + run.waited + '秒', why + (early ? '晚一點開始播，能多存一點。' : ''), this.secs(), first(again), other, straight];
    },
    finish(run) {
      this.show(run);
      const [title, note, ...buttons] = this.card(run, far.start);
      if (run.stalls === 0 && run.end === 16) far.solved = far.start;
      tell(title, note);
      free(...buttons);
    }
  });

  function pairUp(net, runs, heads, more) {
    let told = false;
    const end = Math.max(...runs.map(run => run.end)), close = [more.card[0], more.card[1], next(more.next)];
    level(close);
    lay(runs[1].steps, runs[1].end, { net: net, slots: 12, known: RULER, duel: 1 });
    Object.assign(desk(), { rows: runs.map(run => ({ steps: run.steps, at: 0 })), morph: 1, spots: [] });
    label(heads.map((text, i) => ({ at: '@row' + i, text: () => text + (told ? '：轉圈' + runs[i].stalls + '次，第' + runs[i].end + '秒播完' : ''), look: 'head start', when: () => desk().duel > .9 })));
    const fill = value => { for (const row of desk().rows) row.at = Math.floor(value + 1e-6); };
    const done = () => { told = true; guide.replay = more.still ? null : go; fill(99); app.scene.wake(); tell(close[0], close[1]); free(close[2]); };
    const slow = more.slow || 6;
    const go = () => {
      hold();
      told = false;
      watch(more.watch);
      fill(0);
      glide(0, slow, slow * .22, fill, { curve: steady, delay: .3, done: () => glide(slow, end, (end - slow) * .075, fill, { curve: steady, done: () => wait(.5, done) }) });
    };
    if (more.still || guide.jump || calm()) { done(); return; }
    go();
  }
  const most = run => Math.max(...run.steps.map(step => step.count));
  const wider = {
    name: '位子再多', camera: 'film', same: true,
    enter() {
      unlit();
      const sizes = [6, 12], runs = sizes.map(slots => play(LONG_CUT, slots, 6));
      pairUp(LONG_CUT, runs, sizes.map(slots => slots + '個位子'), {
        watch: '多6個位子，會不會更早播完？', slow: 7, next: '網路沒斷，只是很慢呢？',
        card: [sizes.join('個和') + '個位子，都在第' + runs[1].end + '秒播完', '都先等6秒，同一時間最多都只存' + most(runs[1]) + '段，6個位子就夠放，所以一樣第7秒開始播。下載或播放快慢不同，需要幾段也會變。']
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
      const setup = { net: SLOW.net, each: SLOW.each, known: RULER, seconds: RULER }, asks = ['途中轉圈' + run.stalls + '次，等了' + run.waited + '秒，第' + run.end + '秒播完', '每播一段就要等一段。換成12個位子，會不會比較順？'];
      const done = () => {
        guide.replay = () => { this.unread(); rewinding('下載跟得上嗎？'); rollTo(0, () => wait(.4, go), 14); };
        this.tail = true;
        Object.assign(desk(), { brief: false, hum: '', swift: false, pace: null });
        tell(...asks);
        const answer = value => () => { faster = value; toStep(beside(1)); };
        free(this.secs(), { choice: true, text: '會', act: answer(true) }, { choice: true, text: '不會', act: answer(false) }, Object.assign(next('直接看'), { quiet: true, act: answer(null) }));
      };
      const go = () => {
        hold();
        Object.assign(desk(), { brief: true, pace: null });
        perform([
          { hint: '第1段要下載多久？', to: 1, rate: 1, hold: .2 },
          { hint: '下載到一半的，還放在左邊', to: 1 + HALF, rate: .85, hold: 1.3 },
          { hint: '下載跟得上嗎？', to: WAIT, rate: .85, hold: .2 },
          { to: 5, rate: 1.15, hold: .2 },
          { hint: '後面都一樣，快轉看完', act: () => { Object.assign(desk(), { swift: true, hum: narrow() ? '播1秒，等1秒' : '播1秒，就要等1秒' }); }, to: run.end, rate: 4, hold: .3 }
        ], done);
      };
      if (guide.jump) { lay(run.steps, run.end, setup); done(); return; }
      lay(run.steps, 0, setup);
level([...asks, this.secs(), { choice: true, text: '會' }, { choice: true, text: '不會' }, { quiet: true, text: '直接看' }]);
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
        watch: '多9個位子，會不會比較順？', next: '那要怎樣才不會轉圈？',
        card: [(faster === false ? '猜對了，' : '') + '一模一樣，還是轉圈' + runs[1].stalls + '次', '兩邊同一時間最多都只存' + most(runs[1]) + '段。空位一直都夠，卡住的是下一段還沒下載好。']
      });
    }
  };
  const patient = {
    name: '先存夠', camera: 'film', same: true,
    enter() {
      unlit();
      const runs = [crawl(12, WAIT), crawl(12, ENOUGH)];
      pairUp(SLOW.net, runs, ['先等' + WAIT + '秒', '先等' + ENOUGH + '秒'], {
        watch: '位子都是12個，只改等幾秒', slow: 12, next: '如果是直播呢？',
        card: ['先等' + ENOUGH + '秒，途中就一次都不轉了', '位子都固定12個，一樣第' + runs[1].end + '秒播完，只是先等完。影片只有10段，先存' + most(runs[1]) + '段就夠播到最後，' + most(runs[1]) + '個位子也放得下。']
      });
    }
  };
  const endless = {
    name: '如果是直播', camera: 'film', same: true,
    enter() {
      unlit();
      pairUp(SLOW.net, [crawl(12, WAIT), crawl(12, ENOUGH)], ['先等' + WAIT + '秒', '先等' + ENOUGH + '秒'], {
        still: true, next: '剛才這些東西叫什麼？',
        card: ['如果直播一直繼續，先存的最後還是會用完', '前提是下載一直比播放慢，存進去的趕不上播掉的。有些播放器會降低畫質，讓每一段需要下載的資料變少。']
      });
    }
  };

  const GROUPS = {
    two: { tab: '兩邊', at: [['@net', 'Producer', '生產者'], ['@screen', 'Consumer', '消費者']], say: ['下載是Producer，播放是Consumer', '一個一直做新的放進去，一個一直拿去用。'] },
    mid: { tab: '中間', at: [['@tray', 'Bounded Buffer', '有限的暫存區', 'low']], say: ['中間叫Bounded Buffer', 'Bounded是有限的意思。這裡的規則是一段都不能丟，所以滿了要等，空了也要等。有些視訊通話趕時間，會直接丟掉來不及播的。'] },
    sum: { tab: '數量', at: [[by('E'), 'empty', '空位', 'low flank d'], [by('F'), 'full', '片段', 'low flank']], say: ['兩個Semaphore，各記各的數字', 'empty是還能拿幾個空位，full是還能拿幾段。桌上用同一張牌翻面，真的是兩個分開的數字。'] },
    act: { tab: '拿和交', at: [[by('D'), 'wait()', '拿牌', 'pale flank d'], [by('P'), 'signal()', '交牌', 'pale flank']], say: ['拿牌叫wait()，交牌叫signal()', 'wait()把數字減1，不夠減就先停住。signal()把數字加1，有人在等就叫醒他。'] },
    key: { tab: '鎖', at: [['@net', '一個在放'], ['@screen', '一個在拿']], say: ['這裡沒有另外加鎖（Mutex）', '一個放、一個拿，位置分開，先後有Semaphore管。要是兩個下載都要改同一個位置，就可能互相蓋掉，常見的做法是用第2站的鎖，讓它們輪流改。'] }
  };
  const terms = {
    name: '生產者消費者', camera: 'film', mute: true,
    enter() {
      unlit();
      app.done.stream = true;
      layCards(TOUR + 'DDdP', undefined);
      this.show(null);
    },
    walk() { $('#acts .main').click(); },
    show(key) {
      if (!this.key || this.turn !== guide.turns) { this.turn = guide.turns; if (key && !short()) level(...Object.values(GROUPS).map(group => [...group.say, ...Object.values(GROUPS).map(one => ({ choice: true, tab: true, text: one.tab })), { quiet: true, icon: 'book', open: true, text: '收起專有名詞' }, { text: '回到那支影片' }])); }
      if (!key) $('#guide').style.minHeight = '';
      this.key = key;
      const on = () => plain() && desk().cards > .9, group = GROUPS[key];
      const word = ([at, text, plainWord, look]) => ({ at: at, text: () => (plainWord && !narrow() ? plainWord + ' ' : '') + text, look: look, when: on });
      if (group) { label(group.at.map(word)); tell(...group.say); } else {
        label([word(['@net', '生產者']), word(['@screen', '消費者'])]);
        tell('生產者消費者問題（Producer-\u2060Consumer）', '下載做新的，是生產者。播放拿去用，是消費者。暫存區（Buffer）位子有限，兩邊才要互相等。');
      }
      const book = { quiet: true, icon: 'book', open: Boolean(group), text: group ? '收起專有名詞' : '對照專有名詞', act: () => { this.show(group ? null : 'two'); $('#acts [aria-expanded]').focus({ preventScroll: true }); } };
      const tabs = group ? Object.keys(GROUPS).map(name => ({ choice: true, tab: true, text: GROUPS[name].tab, on: name === key, act: () => { this.show(name); refocus(Object.keys(GROUPS).indexOf(name)); } })) : [];
      free(...tabs, book, next('回到那支影片'));
    }
  };

  const ON_SCREEN = ['下次影片轉圈圈，先看它在等什麼', '短暫斷線，先存好的可以撐一陣子。有網路卻沒地方放，多給位子才可能有用。下載一直跟不上，播放器也可以降低畫質，讓每一段更快下載完。'];
  const BACKSTAGE = ['下載和播放各做各的，靠通知互相配合', '誰該等、什麼時候可以繼續，都要有人通知。這是作業系統裡常見的同步問題。播放器要收網路的資料，也得請作業系統幫忙，這就是系統呼叫（System\u00a0Call）。'];
  const ending = {
    name: '回到影片', camera: 'screen', travel: 1.8, same: true,
    enter() {
      unlit();
      label([]);
      if (table.state.mat > 0) table.away();
      const show = at => app.scene.setFilm({ n: at < 1 ? 9 : 10, part: at < 1 ? at : Math.min(1, at - 1), load: 10, wait: false });
      const close = () => {
        guide.replay = null;
        tell(...BACKSTAGE);
        free({ quiet: true, text: '從頭再玩', act: () => { guess = halt = mine = count = bet = faster = null; far = { slots: 3, start: null, solved: null }; choose.live = false; hands.filled = forced.finished = runOut.played = runOut.met = null; toStep(0); } }, { choice: true, text: '回首頁', act: goHome }, { text: '自己出題玩', act: () => openLab('stream') });
      };
      const done = () => {
        show(2);
        guide.replay = play;
        tell(...ON_SCREEN);
        free({ text: '這跟作業系統有什麼關係？', act: close });
      };
      const play = () => { hold(); watch('再看一次一開始那支影片'); show(0); glide(0, 2, 3.2, show, { delay: 1, curve: steady, done: () => wait(.6, done) }); };
      if (guide.jump || calm()) { done(); return; }
      level([...ON_SCREEN, { text: '這跟作業系統有什麼關係？' }], [...BACKSTAGE, { quiet: true, text: '從頭再玩' }, { choice: true, text: '回首頁' }, { text: '自己出題玩' }]);
      play();
    }
  };

  const steps = [opening, reveal, hands, forced, first, choose, compare, moved, cards, runOut, reverse, named, outage, wider, slowly, useless, patient, endless, terms, ending];
  steps.steady = true;
  return steps;
}
