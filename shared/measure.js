/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
function measure(loaded, rounds) {
  let round = 1;
  const frames = [];
  const busy = [];
  try { new PerformanceObserver(list => busy.push(...list.getEntries())).observe({ type: 'long-animation-frame', buffered: false }); } catch (error) { busy.length = 0; }
  const began = performance.now();
  let last = 0;
  let calmFrames = 0;
  let opening = 0;
  let first = null;
  let station = null;
  let idle = 0;
  let turn = 0;
  let seen = null;
  let tries = 0;
  let pressed = '';
  const act = () => {
    const step = guide.step;
    if (step !== seen) { seen = step; turn = 0; tries = 0; pressed = ''; }
    tries++;
    if (guide.unset) setFlag(20);
    if (guide.sortable) reorder(['P2', 'P3', 'P1']);
    if (step.walk) { step.walk(); return; }
    if (step.open) {
      const turns = station === 'page' ? ['slot1'] : step.name === '不用鎖得到2' ? 'AAABBB' : 'AB';
      const who = turns[turn++ % turns.length];
      pressed += who + ' ';
      step.touch(who);
      return;
    }
    if (step.move && !step.found) { step.move(2); step.judge(); return; }
    const right = all('#acts button').find(node => node.textContent.includes('多給一格')) || all('#acts .choice:not([disabled])').find(node => ['SSD', '一樣第30秒', '影片', '延伸', '2秒', '2種', '管到寫回', '最久沒用', '反而更多', '不會，會', '大家都先', '在等下一段', '播放器', '不會，還是一份', '關掉205', '還算', '不一定', '還能繼續播'].some(word => node.textContent.includes(word)));
    (right || $('#acts .main') || $('#acts .quiet')).click();
  };
  const start = name => { station = name; seen = null; openStation(name); };
  const report = text => {
    window.RESULT = text;
    document.body.append(el('pre', { style: 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:20;background:#fff;color:#1a1d21;padding:24px 30px;border-radius:12px;font:16px/1.8 var(--font);white-space:pre-wrap;width:min(60em,92vw);max-height:92vh;overflow:auto' }, text));
  };
  const mean = list => list.reduce((sum, value) => sum + value, 0) / Math.max(1, list.length);
  const fps = list => Math.round(1000 / mean(list.map(item => item.ms)));
  const blame = item => {
    const end = began + item.at;
    const entry = busy.find(one => one.startTime < end && one.startTime + one.duration > end - item.ms);
    if (!entry) return '沒有記到長時間的程式工作，原因要另外看瀏覽器時間軸';
    return '主執行緒忙' + Math.round(entry.duration) + '毫秒，其中排版' + (entry.styleAndLayoutStart ? Math.round(entry.startTime + entry.duration - entry.styleAndLayoutStart) : 0) + '毫秒';
  };
  const show = () => {
    const slowest = frames.slice().sort((a, b) => b.ms - a.ms);
    const stuck = frames.filter(item => item.ms > 33.4);
    const gl = app.scene.gl;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const names = [...new Set(frames.map(item => item.step))];
    const text = ['顯示卡：' + (info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '未知'),
      '畫面：' + innerWidth + '×' + innerHeight + '，倍率' + trim(app.scene.ratio),
      '從打開網頁到可以操作：' + trim(loaded / 1000) + '秒；可以操作之後，隔' + Math.round(first.ran - loaded) + '毫秒畫下一格；首頁後來最久的一格是' + Math.round(opening) + '毫秒（這三個都不算進下面）',
      '打開主機到第4站：平均' + fps(frames) + ' FPS，最慢1%是' + fps(slowest.slice(0, Math.max(1, Math.round(frames.length / 100)))) + ' FPS',
      '超過33.4毫秒的有' + stuck.length + '次' + (rounds > 1 ? '，第1輪' + stuck.filter(item => item.round === 1).length + '次，第2輪' + stuck.filter(item => item.round === 2).length + '次' : '') + (stuck.length ? '：' : ''),
      ...slowest.slice(0, Math.min(12, stuck.length)).map(item => '　' + (rounds > 1 ? '第' + item.round + '輪，' : '') + '第' + trim(item.at / 1000) + '秒，' + item.step + '，這格' + trim(item.ms) + '毫秒，其中自己的程式' + trim(item.spent) + '毫秒，' + blame(item)),
      '每一步的FPS：' + names.map(name => name + ' ' + fps(frames.filter(item => item.step === name))).join('、')].join('\n');
    report(text);
  };
  const step = now => {
    if (!first) { first = { stamp: now, ran: performance.now(), ready: loaded }; window.FIRST = first; }
    const ms = last ? now - last : 0;
    last = now > loaded ? now : 0;
    if (station === null) {
      opening = Math.max(opening, ms);
      calmFrames = ms > 0 && ms < 40 ? calmFrames + 1 : 0;
      if (calmFrames > 45 || now - began > 6000) start('intro');
      requestAnimationFrame(step);
      return;
    }
    frames.push({ ms: ms, at: now - began, round: round, step: guide.step.name, spent: app.spent });
    const waiting = !guide.busy && !guide.tweens.length && !guide.reel && !app.scene.moving;
    idle = waiting ? idle + 1 : 0;
    if (guide.index === guide.steps.length - 1 && idle > 40) {
      idle = 0;
      if (station === 'stream') { if (round === rounds) { show(); return; } round++; station = null; goHome(); start('intro'); requestAnimationFrame(step); return; }
      start({ intro: 'open', open: 'cpu', cpu: 'sync', sync: 'lock', lock: 'page', page: 'stream' }[station]);
    } else if (idle > 40) {
      idle = 0;
      act();
      if (tries > 60) { report('第' + round + '輪卡在「' + guide.step.name + '」，按了' + tries + '次還過不去。按過的順序：' + pressed); return; }
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
