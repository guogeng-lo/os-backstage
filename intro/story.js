/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
function introStory() {
  const PARTS = { cpu: { name: 'CPU', ring: 'pumpFar', at: 'cpuTop' }, ram: { name: '記憶體', ring: 'ramFar', at: 'ramTop' }, ssd: { name: 'SSD', ring: 'ssdFar', at: 'ssdTop' } };
  const TROUBLES = [
    { station: 'cpu', at: 'cpuTop', side: 'flank d', text: '1 誰先執行？', uses: ['cpu'], why: '這裡先用一個核心示範。工作一起來，誰先用CPU？' },
    { station: 'sync', at: 'bridge', text: '2 為什麼少算？', uses: ['cpu', 'ram'], why: '兩邊輪流用CPU，改的卻是記憶體裡同一份資料。' },
    { station: 'page', at: 'ramTop', side: 'flank', text: '3 記憶體滿了？', uses: ['ram', 'ssd'], why: '記憶體的位子有限。新的資料要進來，哪一份可以先移開？' },
    { station: 'stream', at: 'below', text: '4 影片轉圈圈？', uses: ['cpu', 'ram'], why: '影片從網路下載，先存在記憶體，再拿到螢幕上播。' }
  ];
  const parcels = [];
  const show = () => app.scene.setParcels(parcels);
  function place(...list) { parcels.splice(0, parcels.length, ...list); show(); }
  const at = (spot, size = 1) => ({ from: spot, to: spot, t: 0, size: size });
  function send(from, to, seconds, options = {}) {
    const item = { from: from, to: to, t: 0, size: 1 };
    parcels.push(item);
    glide(0, 1, seconds, value => { item.t = value; show(); }, { delay: options.delay, done: () => { playSound('drop'); if (options.done) options.done(item); } });
  }
  const sign = (part, more) => Object.assign({ at: PARTS[part].at, text: PARTS[part].name, cue: () => guide.step.hint && guide.step.hint[part] && { text: guide.step.hint[part], hot: true }, look: 'head', scene: true, enter: () => app.scene.hover(PARTS[part].ring), leave: () => app.scene.hover(null) }, more);
  const clear = () => { app.scene.hover(null); app.scene.showStage(false); Object.assign(table.state, { mat: 0, chip: 0 }); };

  const where = {
    name: '檔案放在哪裡', camera: 'tour', travel: 3.4,
    enter() {
      clear();
      place();
      this.found = false;
      if (guide.jump) { this.answer('ssd'); return; }
      hold();
      watch('打開主機，看看裡面');
      later(3.6, () => this.ask());
    },
    ask() {
      label(Object.keys(PARTS).map(part => sign(part, { act: () => this.answer(part) })));
      tell('影片檔平常放在哪一個零件？', '一支影片從點開到開始播，要靠這三個零件。猜一個，點零件或下面的名字都可以。');
      free(...Object.keys(PARTS).map(part => ({ choice: true, text: PARTS[part].name, act: () => this.answer(part) })), { quiet: true, text: '直接看答案', act: () => this.answer('ssd') });
    },
    chosen(part) { if (PARTS[part] && !guide.busy && !this.found) this.answer(part); },
    answer(part) {
      app.scene.hover(PARTS[part].ring);
      if (part === 'cpu') { tell('CPU負責做事，不負責存檔案', '上面圓圓的是水冷頭，CPU在它下面。再猜一個。'); return; }
      if (part === 'ram') { tell('記憶體一關機就清空，留不住檔案', '不過等一下就會用到它。再猜一個。'); return; }
      this.found = true;
      label(Object.keys(PARTS).map(name => sign(name)));
      place(at('ssd'));
      playSound('drop');
      tell('放在SSD，關機也不會不見', '這張小卡就是影片檔。SSD放得多，可是拿東西比較慢。打開影片之後，它會跑到哪裡？');
      free(next('打開影片'));
    }
  };

  const load = {
    name: '搬到記憶體', camera: 'tour', travel: 1.6,
    enter() {
      clear();
      label(Object.keys(PARTS).map(name => sign(name)));
      app.scene.hover('ramFar');
      place(at('ssd'));
      if (guide.jump) { place(at('ssd'), at('ram')); this.done(); return; }
      this.play();
    },
    play() {
      this.hint = {};
      place(at('ssd'));
      lead('它會跑到哪裡？', () => send('ssd', 'ram', 1.7, { done: () => { this.hint = { ssd: 'SSD那份還在', ram: '記憶體多了一份' }; app.scene.wake(); later(calm() ? 0 : 1.4, () => this.done()); } }));
    },
    done() {
      this.hint = {};
      guide.replay = () => this.play();
      tell('要用的東西，先複製到記憶體（RAM）', '記憶體快很多，但是放得少，關機就清空。影片是資料，播放器是程式，用到的部分都要先搬進來，原本那份還留在SSD。');
      free(next('換誰來做？'));
    }
  };

  const run = {
    name: '交給CPU', camera: 'labSync', travel: 2.4,
    enter() {
      clear();
      label([sign('cpu', { at: 'cpuTop' }), sign('ram')]);
      app.scene.hover(null);
      place(at('ram', .8));
      const done = () => {
        tell('CPU照著程式（Program）的指令處理資料', '每次只從記憶體拿一小份，做完放回去，一份一份處理完。');
        free(next('那是誰安排這些事？'));
      };
      const trip = left => {
        const item = { from: 'ram', to: 'cpu', t: 0, size: .6 };
        parcels.push(item);
        glide(0, 1, .8, value => { item.t = value; show(); }, { delay: .1, done: () => {
          playSound('tick');
          this.hint = { cpu: short() ? '拿一小份' : '拿一小份來做' };
          glide(1, 0, .8, value => { item.t = value; show(); }, { delay: left === 3 ? .9 : .35, done: () => { parcels.splice(parcels.indexOf(item), 1); this.hint = { ram: '做完放回去' }; show(); if (left > 1) trip(left - 1); else later(calm() ? 0 : .8, () => { this.hint = {}; guide.replay = start; done(); }); } });
        } });
      };
      const start = () => { this.hint = {}; parcels.length = 0; place(at('ram', .8)); hold(); watch('CPU會一次全部拿走嗎？'); later(calm() ? 0 : 1.7, () => trip(3)); };
      if (guide.jump) { place(at('ram', .8), at('cpu', .6)); guide.replay = start; done(); return; }
      hold();
      watch('先把水冷頭藏起來，看底下的CPU');
      later(calm() ? 0 : 3, start);
    }
  };

  const boss = {
    name: '作業系統', camera: 'tour', travel: 2.2,
    enter() {
      clear();
      place(at('ssd'), at('ram'));
      app.scene.hover('ramFar');
      label([sign('cpu', { text: 'CPU：也要執行它', look: 'head flank d' }), sign('ssd'), { at: 'ramTop', text: '作業系統的程式也放這裡', look: 'hot flank', scene: true }]);
      tell('是作業系統（Operating\u00a0System）', 'OS是軟體，不是零件，也要靠CPU才能執行。播放器不能自己去動SSD，要請它幫忙拿檔案，這叫系統呼叫（System\u00a0Call）。');
      free(next('它會遇到什麼麻煩？'));
    }
  };

  const trouble = {
    name: '換你來當', camera: 'tour',
    enter() {
      clear();
      place();
      app.done.intro = true;
      const all = '有四個麻煩在等你，大多要好幾個零件一起配合。照順序玩最好懂，也可以直接點有興趣的。';
      const say = text => { if (guide.step === this) $('#note').textContent = text; };
      label(TROUBLES.map(item => {
        const light = () => { app.scene.hover(item.uses.map(part => PARTS[part].ring)); say(item.why); }, dim = () => { app.scene.hover(null); say(all); };
        return { at: item.at, text: item.text, look: 'ask ' + (item.side || ''), scene: true, act: () => openStation(item.station), enter: light, leave: dim, props: { 'data-to': item.station, onfocus: light, onblur: dim } };
      }));
      tell('程式一多，就要有人決定。換你來當作業系統', all);
      free({ choice: true, text: '程式打開後，發生了什麼？', act: () => openStation('open') }, { text: '第1站：誰先執行？', act: () => openStation('cpu') });
    }
  };

  return [where, load, run, boss, trouble];
}
