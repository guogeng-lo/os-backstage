# OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt
import argparse
import collections
import itertools
import json
import os
import pathlib
import random
import re
import sys
import traceback
from playwright.sync_api import TimeoutError as PlaywrightTimeout, sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
WORDS = argparse.ArgumentParser(add_help=False)
WORDS.add_argument('page', nargs='?')
WORDS.add_argument('--only')
WORDS.add_argument('--report')
WORDS.add_argument('--plan', action='store_true')
OPTIONS = vars(WORDS.parse_args())
PAGE = pathlib.Path(OPTIONS['page']).resolve() if OPTIONS['page'] else HERE.parent / 'index.html'
URL = PAGE.as_uri()
PLAN = HERE / 'ui-plan.json'
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
FLAT = ['--no-sandbox', '--disable-gpu', '--disable-3d-apis']
SOFT = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
KINDS = {'PASS': '通過', 'FAIL': '沒過', 'ERROR': '測試停掉', 'NOTRUN': '沒走到', 'SKIP': '這次不跑', 'NA': '不適用', 'LIMIT': '已知限制', 'NEW': '計畫裡沒登記'}
RESULTS = []
NOW = {'test': ''}


def record(kind, name, detail='', test=None):
    RESULTS.append({'test': test or NOW['test'], 'kind': kind, 'name': name, 'detail': detail})
    text = str(detail)
    print(kind + ' ' + name + ('' if kind == 'PASS' or not text else '  ' + text[:400] + ('…（共%d字，完整的在--report）' % len(text) if len(text) > 400 else '')), flush=True)


def check(name, good, detail=''):
    record('PASS' if good else 'FAIL', name, '' if good else detail)


def absent(names, why):
    for name in names:
        record('NA', name, why)


def limit(name, detail):
    record('LIMIT', name, detail)


plain = lambda name: re.sub(r'\d+', '#', name)


def run_all(browser, tests):
    for test in tests:
        NOW['test'] = test.__name__
        if OPTIONS['only'] and test.__name__ not in OPTIONS['only'].split(','):
            continue
        try:
            test(browser)
        except Exception as error:
            record('ERROR', test.__name__ + '中途停掉', ''.join(traceback.format_exception_only(type(error), error)).strip() + '｜' + '｜'.join(line.strip() for line in traceback.format_exc().split('\n') if 'ui_test.py' in line))
            for context in list(browser.contexts):
                context.close()


def finish(tests):
    names = [test.__name__ for test in tests]
    chosen = OPTIONS['only'].split(',') if OPTIONS['only'] else names
    done = {name: collections.Counter(plain(row['name']) for row in RESULTS if row['test'] == name and row['kind'] != 'ERROR') for name in names}
    if OPTIONS['plan']:
        old = json.loads(PLAN.read_text(encoding='utf-8')) if PLAN.exists() else {}
        plan = {name: sorted(done[name].elements()) if name in chosen else old.get(name, []) for name in names}
        PLAN.write_text(json.dumps(plan, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    plan = json.loads(PLAN.read_text(encoding='utf-8')) if PLAN.exists() else {}
    for name in names:
        want = collections.Counter(plan.get(name, []))
        for item in (want - done[name]).elements():
            if name in chosen:
                record('NOTRUN', item, '計畫裡有，這次沒有走到', name)
            else:
                record('SKIP', item, '這次沒有選' + name, name)
        for item in (done[name] - want).elements():
            record('NEW', item, '新加的測試，要用--plan登記', name)
    count = collections.Counter(row['kind'] for row in RESULTS)
    planned = sum(len(items) for items in plan.values())
    print('\n預計%d項，實際跑了%d項：' % (planned, sum(count[kind] for kind in ('PASS', 'FAIL', 'LIMIT'))) + '、'.join('%s%d' % (KINDS[kind], count[kind]) for kind in KINDS))
    if OPTIONS['report']:
        pathlib.Path(OPTIONS['report']).write_text(json.dumps({'planned': planned, 'counts': {kind: count[kind] for kind in KINDS}, 'results': RESULTS}, ensure_ascii=False, indent=1, default=str), encoding='utf-8')
    return 1 if any(count[kind] for kind in ('FAIL', 'ERROR', 'NOTRUN', 'NEW')) else 0


class Page:
    def __init__(self, browser, width, height, query='', **options):
        self.context = browser.new_context(viewport={'width': width, 'height': height}, **options)
        self.page = self.context.new_page()
        self.errors, self.outside = [], []
        self.page.on('pageerror', lambda error: self.errors.append(str(error)[:300]))
        self.page.on('request', lambda request: None if request.url.startswith(('file:', 'data:', 'blob:')) else self.outside.append(request.url))
        self.page.goto(URL + query, timeout=120000)
        self.page.wait_for_function('window.READY === true', timeout=280000)
        self.page.wait_for_timeout(300)

    def run(self, script, value=None):
        return self.page.evaluate('value => {' + script + '}', value)

    def text(self, selector):
        return self.page.evaluate('selector => document.querySelector(selector).innerText', selector).replace('\n', ' ')

    def close(self):
        self.context.close()


SETUP = """Object.assign(schedule.state, {other: null, switchCost: 0, quantum: 4, newFirst: true, detail: false}, value);
if (value.list) schedule.state.jobs = makeJobs(value.list);
delete schedule.state.list;
Object.assign(schedule.state, {begun: false, time: 0, playing: false, glide: null, hold: 0, picks: []});
schedule.refresh();"""
AT = "Object.assign(schedule.state, {begun: true, playing: false, glide: null, time: value}); schedule.layout();"


def test_p0(browser):
    page = Page(browser, 1366, 768, '?lab=cpu')
    page.run(SETUP, {'list': [[0, 6], [1, 4], [2, 5], [3, 2]], 'algo': 'FCFS', 'other': 'RR', 'quantum': 2, 'switchCost': 2})
    totals = page.run('return schedule.results().map(item => item.total)')
    page.run(AT, 33)
    say, clock = page.text('.say'), page.text('.clock')
    check('P0-1 比較兩種長度不一樣的排法，時間會走到比較長的那一個', totals == [23, 33] and clock == '第33秒，共33秒', (totals, clock))
    check('P0-1 兩張圖各自停在自己的終點', page.run("return [...document.querySelectorAll('.playhead text')].map(node => node.textContent)") == ['第23秒', '第33秒'])
    wrong = []
    for time in range(34):
        page.run(AT, time)
        say = page.text('.say')
        parts = page.run("""const t = value; return schedule.results().map(result => withNames(t >= result.total ? '做完了' : result.steps[t].running ? '在做' + result.steps[t].running : result.steps[t].next ? '正在換成' + result.steps[t].next : '空著'))""", time)
        first = page.run("""const [a, b] = schedule.results(); for (let t = 0; t < 40; t++) { const who = r => t < r.total ? r.steps[t].running : null; if (who(a) !== who(b)) return t; } return -1""")
        if time >= first and time < 33:
            expected = '兩邊都' + parts[0] if parts[0] == parts[1] else '上面' + parts[0] + '，下面' + parts[1]
            if expected not in say:
                wrong.append((time, say, expected))
        if '在做全部做完' in say or '在做沒有工作' in say:
            wrong.append((time, say))
    check('P0-1 每一秒都分得清楚：在做誰、正在換人、空著、做完了', not wrong, wrong)

    page.run(SETUP, {'list': [[0, 24], [0, 3], [0, 3]], 'algo': 'MANUAL', 'switchCost': 2})
    page.run("document.querySelector('.play').click()")
    for name in ('P2', 'P3'):
        page.run("schedule.state.time = schedule.results()[0].total; schedule.layout(); document.querySelector('.token[data-id=' + value + ']').click()", name)
    page.run(AT, page.run('return schedule.results()[0].total'))
    mine = page.run('return schedule.results()[0].avgWaiting')
    best = page.run("return simulateSchedule(schedule.state.jobs, {algo: 'SJF', switchCost: 2}).avgWaiting")
    check('P0-2 自己排成P2、P3、P1，換人成本2，平均等待和短的先做一樣是5', mine == best == 5 and '平均等5秒' in page.text('.sum'), (mine, best, page.text('.sum')))

    page.run(SETUP, {'list': [[0, 4], [2, 3]], 'algo': 'RR', 'quantum': 2, 'newFirst': False})
    page.run(AT, 2)
    say = page.text('.say')
    check('P0-3 時間用完又剛好有人來，不會說沒有人在排隊', '沒有人在排隊' not in say and '圖片也剛好到' in say, say)
    page.close()

    hidden = []
    for width, height in ((1280, 720), (1366, 768), (1600, 900), (1920, 1080), (390, 844), (320, 568)):
        page = Page(browser, width, height, '?lab=cpu')
        for count in range(3, 9):
            page.run(SETUP, {'list': [[0, 24], [0, 3], [0, 3], [0, 8], [0, 5], [0, 12], [0, 2], [0, 30]][:count], 'algo': 'MANUAL'})
            page.run("document.querySelectorAll('.token').forEach(node => { node.style.transition = 'none'; }); document.querySelector('.play').click(); schedule.layout();")
            hidden += page.run("""const boxes = [...document.querySelectorAll('.token[data-at=ready]')].map(node => ({ id: node.dataset.id, all: node.getBoundingClientRect(), name: node.querySelector('b').getBoundingClientRect(), left: node.querySelector('em').getBoundingClientRect() }));
              const show = document.querySelector('.show').getBoundingClientRect(), bad = [];
              for (const a of boxes) {
                if (a.name.left < a.all.left - 1 || a.name.right > a.all.right + 1 || a.left.right > a.all.right + 1 || a.all.right > show.right + 1) bad.push([value, a.id, '字超出去']);
                for (const b of boxes) if (a.id < b.id && a.all.left < b.all.right - 1 && b.all.left < a.all.right - 1 && a.all.top < b.all.bottom - 1 && b.all.top < a.all.bottom - 1) bad.push([value, a.id, b.id, '重疊']);
              }
              return bad""", [width, height, count])
        page.close()
    check('P0-4 自己排：3到8個工作，6種畫面大小，牌子都不重疊、名字都看得到', not hidden, hidden)


def test_lab(browser):
    page = Page(browser, 1366, 768, '?lab=cpu')
    first = page.run("return [...document.querySelectorAll('.sum .small')].map(node => node.textContent)")
    page.page.click('.sum .small')
    check('還沒開始就看得到比較的按鈕，按了先擺好兩種，不會自己開始', first == ['跟「短的先做」比'] and page.run('return [schedule.state.other, schedule.state.time, schedule.state.playing]') == ['SJF', 0, False], (first, page.run('return [schedule.state.other, schedule.state.time, schedule.state.playing]')))
    page.run("schedule.state.other = null; schedule.refresh();")
    page.page.keyboard.press('ArrowRight')
    seen = [page.run('return schedule.state.time')]
    for _ in range(3):
        page.page.keyboard.press('ArrowRight')
        page.page.wait_for_function('schedule.state.glide === null')
        seen.append(page.run('return schedule.state.time'))
    check('下一步依序停在第0、24、27、30秒', seen == [0, 24, 27, 30], seen)
    check('經典例題：平均等17秒，算式是0、24、27', '平均等17秒 （0＋24＋27）÷3' in page.text('.sum'), page.text('.sum'))
    page.run("[...document.querySelectorAll('.sum .small')].find(node => node.textContent.includes('短的先做')).click()")
    page.run(AT, 30)
    facts = page.run("return [...document.querySelectorAll('.facts b')].map(node => node.textContent)")
    check('比較：先來先做17秒，短的先做3秒', facts == ['平均等17秒', '平均等3秒'], facts)
    check('比較完可以直接換我自己排、改比別種、換一題', page.run("return [...document.querySelectorAll('.sum .small')].map(node => node.textContent)") == ['換我自己排', '改跟「短的可以插隊」比', '換一題'])
    page.page.click('.sum .small >> nth=0')
    check('按換我自己排會直接進去', page.run("return schedule.state.algo === 'MANUAL' && schedule.state.other === null && !document.querySelector('.stage').hidden"))

    rng = random.Random(41)
    wrong, words = [], []
    for _ in range(150):
        jobs = [[rng.randrange(12), 1 + rng.randrange(15)] for _ in range(1 + rng.randrange(8))]
        setup = {'list': jobs, 'algo': rng.choice(['FCFS', 'SJF', 'SRTF', 'RR']), 'quantum': 1 + rng.randrange(5), 'switchCost': rng.randrange(4), 'newFirst': rng.random() < .5, 'detail': True}
        page.run(SETUP, setup)
        page.run(AT, page.run('return schedule.results()[0].total'))
        bad = page.run("""const result = schedule.results()[0]; const cells = [...document.querySelectorAll('.right .num')].map(node => node.textContent);
          const want = result.rows.flatMap(row => [row.finish, row.turnaround, row.waiting, row.response]).map(String); return JSON.stringify(cells) === JSON.stringify(want) ? null : [cells, want]""")
        if bad:
            wrong.append((setup, bad))
        words += page.run("""const result = schedule.results()[0], bad = [];
          for (const step of result.steps) { if (!step.events.length) continue; Object.assign(schedule.state, {time: step.time}); schedule.layout(); const text = document.querySelector('.say').innerText;
            if (/undefined|NaN|null/.test(text) || (text.includes('沒有人在排隊') && step.queue.length)) bad.push([step.time, text]); }
          return bad""")
    check('150組隨機題目，畫面上的完成、周轉、等待、回應都和演算法一樣', not wrong, wrong)
    check('150組隨機題目，每一步的說明都沒有空字，也不會說錯有沒有人排隊', not words, words)

    page.run(SETUP, {'list': [[0, 8], [1, 4], [2, 9], [3, 5]], 'algo': 'MANUAL'})
    page.run("document.querySelector('.play').click()")
    for _ in range(14):
        if not page.run('return schedule.results()[0].pending'):
            break
        page.run("""schedule.state.time = schedule.results()[0].pending.time; schedule.layout(); const { pending, steps } = schedule.results()[0];
          const best = pending.options.slice().sort((a, b) => steps[pending.time].left[a] - steps[pending.time].left[b])[0]; document.querySelector('.token[data-id=' + best + ']').click()""")
    page.run(AT, page.run('return schedule.results()[0].total'))
    check('自己排：每次都挑剩最少的，結果等於短的可以插隊的6.5秒', page.run('return schedule.results()[0].avgWaiting') == 6.5 and '短的可以插隊6.5' in page.text('.sum'), page.text('.sum'))
    count = page.run('return schedule.state.picks.length')
    page.page.click('text=收回上一個決定')
    check('可以收回上一個決定', page.run('return schedule.state.picks.length') == count - 1 and page.run("return document.querySelectorAll('.token.can').length") > 1)

    page.run(SETUP, {'list': [[0, 6], [1, 4], [2, 5], [3, 2]], 'algo': 'RR', 'quantum': 2})
    page.run(AT, 7)
    page.run("document.querySelector('.token[data-id=P2]').click()")
    card = page.text('.pcb')
    check('點工作會看到PCB：PID、程式計數器、暫存器、排程資訊、目前狀態', all(word in card for word in ('圖片（P2）的PCB', 'PID 2', '程式計數器', 'CPU暫存器', '排程資訊', 'Context Switch', '已經等了4秒')) and page.run("return document.querySelector('.states text.here').textContent") == '排隊', card)
    page.run("document.querySelector('.pcb .shut').click()")

    page.run(SETUP, {'list': [[0, 24], [0, 3], [0, 3]], 'algo': 'FCFS'})
    box = page.page.locator('.job-rows input')
    box.nth(1).fill('5'); box.nth(1).press('Enter')
    check('改數字會重算', page.run('return schedule.state.jobs[0].burst === 5 && schedule.state.example === -1 && schedule.results()[0].total === 11'))
    for typed, kept in (('-4', 1), ('500', 99), ('abc', 1)):
        page.run("const node = document.querySelectorAll('.job-rows input')[1]; node.value = value; node.dispatchEvent(new Event('change'))", typed)
        got = page.run('return schedule.state.jobs[0].burst')
        check('輸入' + typed + '會變成允許的' + str(kept), got == kept, got)
    for _ in range(5):
        page.page.click('.add')
    check('最多8個工作', page.run("return schedule.state.jobs.length === 8 && document.querySelector('.add').hidden"))
    page.page.click('.drop >> nth=0')
    check('可以刪掉工作，編號會重新排', page.run('return schedule.state.jobs.map(job => job.id).join()') == 'P1,P2,P3,P4,P5,P6,P7')
    for key, algo in (('2', 'SJF'), ('3', 'SRTF'), ('4', 'RR'), ('5', 'MANUAL'), ('1', 'FCFS')):
        page.run('document.activeElement.blur()')
        page.page.keyboard.press(key)
        check('數字鍵' + key + '切到' + algo, page.run('return schedule.state.algo') == algo)
    check('沒有連到外面的網路', page.outside == [], page.outside)
    check('自由實驗：沒有程式錯誤', page.errors == [], page.errors)
    page.close()

    lost = []
    for setup in ({'list': [[0, 8], [1, 4], [2, 9]], 'algo': 'RR', 'quantum': 3, 'switchCost': 1, 'newFirst': False}, {'list': [[0, 6], [2, 4]], 'algo': 'SJF', 'other': 'RR', 'quantum': 2}, {'list': [[0, 5], [0, 5]], 'algo': 'MANUAL'}):
        page = Page(browser, 1366, 768, '?lab=cpu')
        page.run(SETUP, setup)
        page.page.reload()
        page.page.wait_for_function('window.READY === true')
        got = page.run('const { jobs, algo, other, quantum, switchCost, newFirst } = schedule.state; return { list: jobs.map(job => [job.arrival, job.burst]), algo, other, quantum, switchCost, newFirst }')
        lost += [(key, setup[key], got[key]) for key in setup if got[key] != setup[key]]
        page.close()
    check('重新整理之後，題目、排法、比較和設定都還在', not lost, lost)

    cut = []
    for width, height in ((1280, 720), (1366, 768), (1440, 900), (1920, 1080), (390, 844), (320, 568), (844, 390)):
        page = Page(browser, width, height, '?lab=cpu')
        for count in (3, 5, 8):
            page.run(SETUP, {'list': [[i, 3 + i * 3] for i in range(count)], 'algo': 'RR'})
            page.run(AT, 9)
            state = page.run("const play = document.querySelector('.play').getBoundingClientRect(); return { wide: document.documentElement.scrollWidth, inside: document.querySelector('.show').scrollWidth - document.querySelector('.show').clientWidth, play: play.bottom <= innerHeight + 1 && play.top >= 0 }")
            if state['wide'] > width or state['inside'] > 1 or not state['play']:
                cut.append((width, height, count, state))
        page.close()
    check('7種畫面大小都不會左右捲動，播放按鈕一直看得到', not cut, cut)

    moved, loose = [], []
    PLACE = """const box = name => { const node = [...document.querySelectorAll('.lab-page:not([hidden]) ' + name)].find(item => item.getClientRects().length); if (!node) return null; const at = node.getBoundingClientRect(); return [Math.round(at.top), Math.round(at.bottom)]; };
      const tokens = [...document.querySelectorAll('.token:not([data-at=done])')].filter(node => node.offsetParent).map(node => node.getBoundingClientRect()), stage = document.querySelector('.stage').getBoundingClientRect(), cpu = document.querySelector('.chip').getBoundingClientRect();
      const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      return { charts: box('.charts'), sum: box('.sum'), bar: box('.transport'), stage: box('.stage'), say: box('.say'), last: Math.round(Math.max(cpu.bottom, ...tokens.map(at => at.bottom))), bad: tokens.some((a, i) => a.right > innerWidth || a.bottom > stage.bottom + 1 || tokens.some((b, k) => k > i && hit(a, b)) || (hit(a, cpu) && !(a.left >= cpu.left && a.right <= cpu.right))) }"""
    for width, height in ((375, 667), (320, 568), (390, 844)):
        page = Page(browser, width, height, '?lab=cpu')
        page.run("document.head.append(Object.assign(document.createElement('style'), { textContent: '.token { transition: none !important; }' }));")
        for setup in ({'list': [[0, 24], [0, 3], [0, 3]], 'algo': 'FCFS'}, {'list': [[0, 24], [0, 3], [0, 3]], 'algo': 'RR'}, {'list': [[0, 8], [1, 4], [2, 9], [3, 5]], 'algo': 'SRTF'}, {'list': [[0, 9], [0, 4], [3, 7], [3, 3], [8, 5], [9, 2], [12, 6], [30, 4]], 'algo': 'RR', 'quantum': 3, 'switchCost': 1}, {'list': [[0, 24], [0, 3], [0, 3]], 'algo': 'FCFS', 'other': 'SJF'}):
            page.run(SETUP, setup)
            page.run('schedule.layout()')
            seen = [page.run(PLACE)]
            for time in range(page.run('return Math.max(...schedule.results().filter(Boolean).map(result => result.total))') + 1):
                page.run(AT, time)
                page.run('schedule.layout()')
                seen.append(page.run(PLACE))
            if any(max(abs(one[name][0] - seen[0][name][0]) for one in seen) > 1 for name in ('charts', 'sum', 'bar')) or not setup.get('other') and any(one['bad'] for one in seen):
                moved.append((width, len(setup['list']), setup['algo'], [(i - 1, one) for i, one in enumerate(seen) if one['bad'] or abs(one['charts'][0] - seen[0]['charts'][0]) > 1]))
            if not setup.get('other') and seen[0]['charts'][0] - seen[0]['last'] > 60:
                loose.append((width, len(setup['list']), seen[0]))
            if (width, height) == (375, 667) and len(setup['list']) <= 4 and (seen[-1]['sum'][0] + 34 if setup.get('other') else seen[-1]['sum'][1]) > seen[-1]['bar'][0] + 1:
                loose.append((width, len(setup['list']), '結果被播放列擋住', seen[-1]))
        page.close()
    check('手機的CPU自由實驗：從頭播到尾，圖表和按鈕都不會上下跳，牌子不會重疊', not moved, moved)
    check('手機的CPU自由實驗：工作和甘特圖中間沒有大片空白，3到4個工作一個畫面看得完', not loose, loose)

    page = Page(browser, 1100, 700, '?lab=cpu', reduced_motion='reduce')
    page.run("document.querySelector('.play').click()")
    page.page.keyboard.press('ArrowRight')
    check('系統設定減少動態時，下一步直接跳過去', page.run('return schedule.state.glide === null && schedule.state.time === 24'), page.run('return schedule.state.time'))
    page.close()

    page = Page(browser, 1280, 720)
    check('沒有WebGL時會說明，也還能進自由實驗', page.page.is_visible('#lost') and not page.page.is_visible('#start'))
    page.page.click('#to-lab')
    page.page.wait_for_timeout(400)
    check('沒有WebGL時，自由實驗照常可以用', page.page.is_visible('.play') and page.errors == [], page.errors)
    page.close()


PROGRAMS = {'none': 'LAS', 'load': 'KLUAS', 'store': 'LAKSU', 'mutex': 'KLASU'}


def model(mode, threads, loops, order):
    program = PROGRAMS[mode] * loops
    place, hand, seen, line = [0] * threads, [None] * threads, [0] * threads, []
    counter, writes, owner = 0, 0, None
    frames = [(0, tuple(hand), None, False)]
    for who in order:
        if who in line or place[who] == len(program):
            return None
        act, lost = program[place[who]], False
        if act == 'K' and owner is not None:
            line.append(who)
        else:
            place[who] += 1
            if act == 'K':
                owner = who
            elif act == 'L':
                hand[who], seen[who] = counter, writes
            elif act == 'A':
                hand[who] += 1
            elif act == 'S':
                lost = writes > seen[who]
                counter, writes = hand[who], writes + 1
            elif act == 'U':
                owner = line.pop(0) if line else None
                if owner is not None:
                    place[owner] += 1
        frames.append((counter, tuple(hand), owner, lost))
    return frames, all(spot == len(program) for spot in place)


def test_sync_lab(browser):
    page = Page(browser, 1366, 768, '?lab=sync')
    press = lambda text: page.page.click('.thread button:has-text("' + text + '")')
    for _ in range(3):
        press('A：')
        press('B：')
    rows = page.run("return [...document.querySelectorAll('.history tbody tr')].map(row => [...row.children].map(cell => cell.textContent).join())")
    check('自由實驗第2站：沒有鎖，A和B輪流點LOAD、ADD、STORE，計數器從0只變成1', page.text('.shared b') == '1' and '少算了1次' in page.text('#lab-sync .say') and rows[0] == '0,,開始,0,–,–' and rows[-1] == '6,B,寫回 STORE,1,1,1', (page.text('.shared b'), rows))
    page.page.click('#lab-sync .sum .small')
    page.run("labs.sync.state.playing = false; labs.sync.go(99)")
    check('一樣的順序換成Mutex再跑，計數器得到2', page.text('.shared b') == '2' and '都有算到' in page.text('#lab-sync .say') and page.run("return labs.sync.state.mode") == 'mutex', page.text('#lab-sync .say'))
    page.page.click('#lab-sync .transport .small:has-text("重來")')
    press('A：')
    press('B：')
    stuck = page.run("return [...document.querySelectorAll('.thread button')].map(node => [node.textContent, node.disabled])")
    check('Mutex的時候，沒拿到鎖的按鈕會停用，寫著在等鎖', stuck == [['A：讀取 LOAD', False], ['在等鎖', True]] and 'B在等' in page.text('.shared p'), (stuck, page.text('.shared p')))

    rng = random.Random(77)
    wrong, words = [], []
    for turn in range(140):
        mode, threads, loops = rng.choice(list(PROGRAMS)), rng.randrange(2, 5), rng.randrange(1, 4)
        page.run("labs.sync.load({ mode: value[0], threads: value[1], loops: value[2] })", [mode, threads, loops])
        order = []
        while True:
            can = page.run("return [...document.querySelectorAll('.thread button')].flatMap((node, i) => (node.disabled ? [] : [i]))")
            if not can:
                break
            who = rng.choice(can)
            order.append(who)
            page.run("document.querySelectorAll('.thread button')[value].click()", who)
        frames, over = model(mode, threads, loops, order)
        seen = page.run("""const out = []; for (let at = 0; at < labs.sync.steps().length; at++) { labs.sync.go(at); out.push([document.querySelector('.shared b').textContent, [...document.querySelectorAll('.register b')].map(node => node.textContent), document.querySelector('.shared p').textContent, document.querySelector('#lab-sync .say').innerText, document.querySelector('.shared').classList.contains('lost')]); } return out""")
        if not over or len(seen) != len(frames):
            wrong.append((mode, order, '沒有做完'))
        for at, ((counter, hand, owner, lost), (text, registers, lock, say, flag)) in enumerate(zip(frames, seen)):
            want = [str(counter), ['–' if value is None else str(value) for value in hand]]
            holds = '沒有鎖' if mode == 'none' else '鎖在' + 'ABCD'[owner] + '那裡' if owner is not None else '鎖沒有人拿'
            if [text, registers] != want or not lock.startswith(holds) or flag != lost:
                wrong.append((mode, order[:at], want, text, registers, lock, flag, lost))
            if 'undefined' in say or 'null' in say or 'NaN' in say or (lost and at < len(frames) - 1) != ('Lost Update' in say):
                words.append((mode, order[:at], say))
        if (mode == 'mutex' and frames[-1][0] != threads * loops) or ('少算了' in seen[-1][3]) != (frames[-1][0] != threads * loops):
            wrong.append((mode, order, frames[-1], seen[-1][3]))
    check('140組隨機設定和順序：計數器、暫存器、鎖在誰手上，每一步都和另一套獨立寫的一樣，Mutex一定全部算到', not wrong, wrong)
    check('140組的說明都沒有空字，只有真的蓋掉別人才說Lost Update', not words, words)

    page.run("labs.sync.load({ mode: 'none', threads: 2, loops: 1 })")
    for name, want in (('輪流', '1'), ('一個做完', '2')):
        page.page.click('.plans .small:has-text("' + name + '")')
        page.run('labs.sync.state.playing = false; labs.sync.go(99)')
        check('直接排好「' + name + '」會做到最後，結果是' + want, page.text('.shared b') == want and page.run("return labs.sync.steps().length") == 7)
    check('列出全部20種排法，也說不是機率', all(word in page.text('#lab-sync .sum') for word in ('20種', '2種得到2', '18種得到1', '不是機率')), page.text('#lab-sync .sum'))
    page.run('labs.sync.go(2); document.activeElement.blur();')
    page.page.keyboard.press('b')
    check('退回第2步改點B，後面會重新接', page.run('return labs.sync.state.order.join()') == '1,1,2' and page.run('return labs.sync.steps().length') == 4, page.run('return labs.sync.state.order.join()'))
    page.run("labs.sync.load({ mode: 'store', threads: 3, loops: 2 }); for (const id of [1, 2, 3, 1, 2]) labs.sync.press(id);")
    page.page.reload()
    page.page.wait_for_function('window.READY === true')
    check('重新整理之後，設定和順序都還在', page.run('const { mode, threads, loops, order } = labs.sync.state; return [mode, threads, loops, order.join()]') == ['store', 3, 2, '1,2,3,1,2'])
    for query in ('?lab=sync&mode=abc', '?lab=sync&n=9', '?lab=sync&order=111111111', '?lab=sync&mode=mutex&order=1222'):
        page.page.goto(URL + query)
        page.page.wait_for_function('window.READY === true')
        page.run("labs.sync.arrange('whole'); labs.sync.state.playing = false; labs.sync.go(99);")
    check('網址被改壞也打得開，沒有程式錯誤', page.errors == [] and page.text('.shared b') == '2', (page.errors, page.text('.shared b')))
    page.close()


def test_lock_lab(browser):
    page = Page(browser, 1366, 768, '?lab=lock')
    press = lambda text: page.page.click('#lab-lock .thread button:has-text("' + text + '")')
    for who in 'ABAB':
        press(who + '：')
    rows = page.run("return [...document.querySelectorAll('#lab-lock .history tbody tr')].map(row => [...row.children].map(cell => cell.textContent).join())")
    off = page.run("return [...document.querySelectorAll('#lab-lock .thread button')].map(node => [node.textContent, node.disabled])")
    check('自由實驗死結：A、B輪流點，互相等，圍成一圈', 'A等B，B等A，圍成一圈' in page.text('#lab-lock .say') and rows == ['0,,開始,–,–,–', '1,A,拿1號鎖,A,–,–', '2,B,拿2號鎖,A,B,–', '3,A,要拿2號鎖，在等,A,B,A', '4,B,要拿1號鎖，在等,A,B,A、B'] and off == [['在等2號', True], ['在等1號', True]], (page.text('#lab-lock .say'), rows, off))
    check('說出全部8種走法、4種會卡住，也說不是機率', all(word in page.text('#lab-lock .sum') for word in ('8種走法', '4種會卡住', '不是機率')), page.text('#lab-lock .sum'))
    page.page.click('#lab-lock .sum .small:has-text("都先拿號碼小的")')
    page.run('labs.lock.state.playing = false; labs.lock.go(99)')
    check('換成都先拿號碼小的，用一樣的順序就做得完', '沒有卡住' in page.text('#lab-lock .say') and '6種走法，沒有一種會卡住' in page.text('#lab-lock .sum') and page.run('return labs.lock.state.rule') == 'same', page.text('#lab-lock .say'))
    page.run("labs.lock.load({ rule: 'own', people: 3, flips: [0, 0, 0, 0] })")
    page.page.click('#lab-lock .wants button >> nth=2')
    check('對調其中一個人的順序，就沒有一種會卡住', page.run('return labs.lock.facts().stuck') == 0 and '先1號鎖，再3號鎖' in page.text('#lab-lock .wants'), page.text('#lab-lock .wants'))
    cases = json.loads((HERE / 'fixtures.json').read_text(encoding='utf-8'))['locks']
    wrong, words = [], []
    for item in random.Random(5).sample(cases, 150):
        flips = [int(plan[0] != i) for i, plan in enumerate(item['plans'])]
        page.run("labs.lock.load({ rule: value[0], people: value[1].length, flips: value[1].concat([0, 0, 0, 0]).slice(0, 4) }); for (const id of value[2]) document.querySelectorAll('#lab-lock .thread button')[id - 1].click();", [item['rule'], flips, item['expected']['order']])
        seen = page.run("""const out = [], count = labs.lock.state.people; for (let at = 1; at < labs.lock.steps().length; at++) { labs.lock.go(at); const cells = [...document.querySelectorAll('#lab-lock .history tbody tr')[at].children].map(cell => cell.textContent);
          out.push([cells.slice(3, 3 + count), cells[3 + count], document.querySelectorAll('#lab-lock .web .tip').length, document.querySelector('#lab-lock .say').innerText, [...document.querySelectorAll('#lab-lock .holding b')].map(node => node.textContent)]); } return out""")
        if len(seen) != len(item['expected']['log']):
            wrong.append((item['rule'], item['expected']['order'], '步數不一樣'))
        for (owners, waiting), (cells, queue, tips, say, hands) in zip(item['expected']['log'], seen):
            want = ['–' if owner is None else 'ABCD'[owner - 1] for owner in owners]
            held = ['、'.join(str(lock + 1) + '號' for lock, owner in enumerate(owners) if owner == i + 1) or '沒有鎖' for i in range(len(owners))]
            if cells != want or sorted(queue.replace('–', '').replace('、', '')) != ['ABCD'[who - 1] for who in waiting] or hands != held or (tips > 0) != bool(waiting):
                wrong.append((item['rule'], item['plans'], want, cells, waiting, queue, hands, tips))
            if 'undefined' in say or 'null' in say or 'NaN' in say:
                words.append((item['rule'], say))
    check('150組隨機設定和順序：每把鎖在誰手上、誰在等、圖上的箭頭，每一步都和另一套獨立寫的一樣', not wrong, wrong)
    check('150組的說明都沒有空字', not words, words)
    page.run("labs.lock.load({ rule: 'bank', people: 4, flips: [0, 1, 0, 0] }); for (const id of [1, 2, 3]) labs.lock.press(id);")
    before = page.run('const { rule, people, flips, order } = labs.lock.state; return [rule, people, flips.join(), order.join()].join("/")')
    page.page.reload()
    page.page.wait_for_function('window.READY === true')
    check('重新整理之後，設定和順序都還在', page.run('const { rule, people, flips, order } = labs.lock.state; return [rule, people, flips.join(), order.join()].join("/")') == before, before)
    for query in ('?lab=lock&rule=abc', '?lab=lock&n=9', '?lab=lock&order=9999', '?lab=lock&rule=back&order=1212&flip=zz'):
        page.page.goto(URL + query)
        page.page.wait_for_function('window.READY === true')
        page.run("labs.lock.arrange('whole'); labs.lock.state.playing = false; labs.lock.go(99);")
    check('網址被改壞也打得開，沒有程式錯誤', page.errors == [] and '沒有卡住' in page.text('#lab-lock .say'), (page.errors, page.text('#lab-lock .say')))
    page.page.goto(URL + '?lab=lock&rule=own&n=2&flip=00&order=1212')
    page.page.wait_for_function('window.READY === true')
    page.page.click('#labs [data-lab=sync]')
    check('從死結換到程序同步，不會把別頁的順序帶過去', page.run('return labs.sync.state.order.length') == 0)
    page.close()


def test_page_lab(browser):
    page = Page(browser, 1366, 768, '?lab=page')
    first = page.run("return [...document.querySelectorAll('#lab-page .sum .small')].map(node => node.textContent)")
    page.page.click('#lab-page .sum .small')
    set_up = page.run('return [labs.page.state.other, labs.page.state.at, labs.page.state.playing]')
    check('自由實驗第3站：還沒開始就看得到「跟LRU比」，按了先擺好兩種，不會自己開始', first == ['跟LRU比'] and set_up == ['LRU', 0, False], (first, set_up))
    page.run("labs.page.load({ pages: labs.page.state.pages, frames: 3, algo: 'FIFO' })")

    def typed(text):
        page.page.fill('#reference', text)
        page.page.press('#reference', 'Enter')

    facts = "return [...document.querySelectorAll('.frames .facts')].map(node => node.innerText.split(/\\s+/).join(' '))"
    say = lambda: page.text('#lab-page .say')
    typed('7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1')
    got = {}
    for algo in ('FIFO', 'LRU', 'OPT', 'CLOCK'):
        page.run("labs.page.load({ pages: labs.page.state.pages, frames: 3, algo: value }); labs.page.go(99)", algo)
        got[algo] = page.run("return labs.page.results()[0].faults")
    check('自由實驗第3站：自己輸入20個的題目，3格時FIFO 15次、LRU 12次、OPT 9次', [got['FIFO'], got['LRU'], got['OPT']] == [15, 12, 9], got)
    notes = []
    for text, word in (('', '至少要有一個'), ('1, 2, x', '「x」不行'), ('1 -2 3', '「-2」不行'), ('1 2.5', '「2.5」不行'), ('1000', '「1000」不行'), (' '.join(['1'] * 41), '現在有41個')):
        typed(text)
        note = page.text('#reference-note')
        if word not in note or page.run("return labs.page.state.pages.length") != 20 or page.page.get_attribute('#reference', 'aria-invalid') != 'true':
            notes.append((text[:20], note))
    check('輸入不合理會說哪裡錯，題目不會被換掉', not notes, notes)
    typed('0，1、2 3,999')
    check('逗號、頓號、空格都可以隔開，0和999也可以', page.run('return labs.page.state.pages.join()') == '0,1,2,3,999' and page.page.get_attribute('#reference', 'aria-invalid') == 'false')
    clipped = []
    for value, want in (('0', 1), ('-3', 1), ('99', 10), ('abc', 1), ('4', 4)):
        page.run("const node = document.querySelector('#lab-page .stepper input'); node.value = value; node.dispatchEvent(new Event('change'))", value)
        clipped.append(page.run('return labs.page.state.frames') == want)
    check('格數只能是1到10', all(clipped), clipped)

    fixtures = json.loads((HERE / 'fixtures.json').read_text(encoding='utf-8'))['paging']
    READ = """const read = node => { const rows = [...node.querySelectorAll('tbody tr')].map(row => [...row.querySelectorAll('td')].map(cell => cell.textContent)); const foot = [...node.querySelectorAll('tfoot tr')].map(row => [...row.querySelectorAll('td')].map(cell => cell.textContent));
      return foot[0].map((mark, i) => [mark === 'H', foot[1][i] === '' ? null : Number(foot[1][i]), rows.map(row => row[i]).filter(Boolean).map(Number).sort((a, b) => a - b)]); };"""
    wrong, words = [], []
    for number, item in enumerate(fixtures[:120]):
        for algo, other in (('FIFO', 'LRU'), ('OPT', 'CLOCK')):
            page.run("labs.page.load({ pages: value[0], frames: value[1], algo: value[2], other: value[3] }); labs.page.go(99)", [item['pages'], item['frames'], algo, other])
            shown = page.run(READ + "return [...document.querySelectorAll('#lab-page .frames')].map(read)")
            for name, table in ((algo, shown[0]), (other, shown[1])):
                if table != item['expected'][name]:
                    wrong.append((number, name))
        if number % 4:
            continue
        for algo in ('FIFO', 'LRU', 'OPT', 'CLOCK'):
            page.run("labs.page.load({ pages: value[0], frames: value[1], algo: value[2] })", [item['pages'], item['frames'], algo])
            pages = item['pages']
            texts = page.run("return Array.from({ length: value }, (_, i) => { labs.page.go(i + 1); return document.querySelector('#lab-page .say').innerText; })", len(pages) - 1)
            for now, text in enumerate(texts):
                step = item['expected'][algo][now]
                bad = any(word in text for word in ('undefined', 'null', 'NaN', 'Infinity', '第0個'))
                bad = bad or ('已經在' in text) != step[0] or (step[1] is not None) != ('搬走第%s頁' % step[1] in text)
                if step[1] is not None and algo != 'CLOCK':
                    gone = step[1]
                    if algo == 'LRU':
                        when = max(i for i in range(now) if pages[i] == gone)
                        bad = bad or '上次用到是第%d個' % (when + 1) not in text
                    if algo == 'FIFO':
                        when = max(i for i in range(now) if pages[i] == gone and not item['expected'][algo][i][0])
                        bad = bad or '在第%d個就進來了' % (when + 1) not in text
                    if algo == 'OPT':
                        later = [i for i in range(now + 1, len(pages)) if pages[i] == gone]
                        bad = bad or ('要到第%d個才會再用到' % (later[0] + 1) if later else '後面不會再用到') not in text
                if bad:
                    words.append((number, algo, now + 1, text))
    check('120題隨機序列×4種規則：畫面上的表格每一格都和另一套獨立寫的Python一樣', not wrong, wrong)
    check('30題一步一步看，說明裡的「第幾個進來、上次用到、下次用到」都對', not words, words)

    page.page.select_option('#lab-page select[aria-label=換一題]', '1')
    page.run('labs.page.go(5)')
    fork = say()
    page.run('labs.page.go(99)')
    first = (page.run(facts), say())
    page.page.select_option('#lab-page select[aria-label=換一題]', '2')
    page.run('labs.page.go(99)')
    second = (page.run(facts), say())
    check('內建兩題FIFO和LRU不同的案例：5次比4次，改最後一個變成4次比5次', all(word in text for word, text in (('Fault 5次', first[0][0]), ('Fault 4次', first[0][1]), ('LRU比較少', first[1]), ('Fault 4次', second[0][0]), ('Fault 5次', second[0][1]), ('FIFO比較少', second[1]))), (first, second))
    check('比較到第一次不一樣的地方，會說兩邊各搬走誰、為什麼', all(word in fork for word in ('從這裡開始不一樣', 'FIFO搬走第1頁', 'LRU搬走第2頁', '隔最久')), fork)
    same = []
    for _ in range(12):
        page.page.click('text=隨機出一題')
        page.run('labs.page.go(99)')
        result = page.run('return labs.page.results().map(item => item.faults)')
        if result[0] == result[1]:
            same.append(result)
    check('隨機出題，FIFO和LRU的次數一定不同', not same, same)
    page.page.select_option('#lab-page select[aria-label=換一題]', '3')
    curve = page.run("return [...document.querySelectorAll('.curve .value')].map(node => Number(node.textContent)).concat(document.querySelectorAll('.curve .rise').length)")
    check('每種格數的圖：3格9次、4格10次，變多的那一段標出來', curve == [12, 12, 9, 10, 5, 5, 5, 1] and 'Bélády' in page.text('.curve'), curve)

    page.run("labs.page.load({ pages: [1, 2, 1, 3, 4, 1], frames: 3, algo: 'MANUAL' })")
    page.page.click('#lab-page .play')
    AUTO = "for (let i = 0; i < 60 && labs.page.state.playing; i++) labs.page.tick(500)"
    page.run(AUTO)
    stop = (page.run('return labs.page.state.at'), page.page.locator('.decide .small').count(), page.page.is_disabled('#lab-page .play'))
    page.page.click('.decide .small >> nth=0')
    page.run(AUTO)
    page.page.click('.decide .small >> nth=1')
    page.run('labs.page.go(99)')
    lost = page.run('return labs.page.results()[0].faults')
    page.page.click('text=收回上一個決定')
    page.page.click('text=收回上一個決定')
    page.page.click('.decide .small >> nth=1')
    page.run('labs.page.go(99)')
    check('我自己選：滿了會停下來等，選第1頁5次，收回改選第2頁4次', stop == (4, 3, True) and lost == 5 and page.run('return labs.page.results()[0].faults') == 4 and 'LRU 4次' in page.text('#lab-page .sum'), (stop, lost, page.text('#lab-page .sum')))
    lost = []
    for setup in ({'pages': [3, 0, 999, 3], 'frames': 2, 'algo': 'LRU', 'other': 'OPT', 'curve': True}, {'pages': [1, 2, 3], 'frames': 7, 'algo': 'CLOCK', 'other': None, 'curve': False}, {'pages': [5, 5], 'frames': 1, 'algo': 'MANUAL', 'other': None, 'curve': False}):
        page.run("openLab('page'); labs.page.load(value)", setup)
        page.page.reload()
        page.page.wait_for_function('window.READY === true')
        now = page.run('const { pages, frames, algo, other, curve } = labs.page.state; return { pages, frames, algo, other, curve }')
        if now != setup:
            lost.append((setup, now))
    check('頁面置換重新整理之後，題目和設定都還在', not lost, lost)
    for query in ('?lab=page&ref=abc', '?lab=page&ref=1-2&frames=99', '?lab=page&ref=1-2&algo=XYZ', '?lab=page&ref=1-2-3&vs=FIFO'):
        page.page.goto(URL + query)
        page.page.wait_for_function('window.READY === true')
    check('頁面置換：網址被改壞也打得開，沒有程式錯誤，也沒有連到外面的網路', page.errors == [] and page.outside == [], (page.errors, page.outside))
    page.close()

    cut = []
    for width, height in ((1280, 720), (1366, 768), (1920, 1080), (390, 844), (320, 568), (844, 390), (768, 1024)):
        page = Page(browser, width, height, '?lab=page')
        looks = [("openLab('page'); labs.page.load({ pages: Array.from({ length: 40 }, (_, i) => i * 37 % 1000), frames: 10, algo: 'FIFO', other: 'LRU', curve: true }); labs.page.go(33);", '40個'),
                 ("openLab('page'); labs.page.load({ pages: [1, 2, 1, 3, 4, 1], frames: 3, algo: 'MANUAL' }); labs.page.go(4);", '自己選'),
                 ("openLab('sync'); labs.sync.load({ mode: 'mutex', threads: 4, loops: 5 }); for (const id of [1, 2, 3, 4, 1]) labs.sync.press(id);", '4個執行緒'),
                 ("openLab('sync'); labs.sync.load({ mode: 'none', threads: 2, loops: 1 }); labs.sync.arrange('turns'); labs.sync.state.playing = false; labs.sync.go(6);", '做完')]
        for script, name in looks:
            page.run(script)
            state = page.run("""const lab = document.querySelector('.lab-page:not([hidden])'), show = lab.querySelector('.show'), play = lab.querySelector('.play').getBoundingClientRect(), tab = document.querySelector('#to-lab').getBoundingClientRect(), bar = lab.querySelector('.transport').getBoundingClientRect();
              const covered = [...lab.querySelectorAll('.decide .small, .thread button')].filter(node => node.offsetParent).some(node => { node.scrollIntoView({ block: 'center' }); const box = node.getBoundingClientRect(); return (box.bottom > bar.top + 1 && box.top < bar.bottom) || box.right > innerWidth + 1; });
              const now = lab.querySelector('thead .now'), box = now && now.getBoundingClientRect();
              return [document.documentElement.scrollWidth <= innerWidth, show.scrollWidth - show.clientWidth <= 1, play.top < innerHeight && play.bottom <= innerHeight + 1, tab.right <= innerWidth, !covered, !box || (box.left >= 0 && box.right <= innerWidth + 1)]""")
            if not all(state):
                cut.append((width, height, name, state))
        page.close()
    check('第2、3站自由實驗，7種畫面大小都不會左右捲動，播放按鈕看得到，要按的沒有被擋住', not cut, cut)


def test_pages(browser):
    root, name = PAGE.parent, '四個主題的獨立頁面都打得開、按了會動、看得到作者、素材與授權點得開，也都能回首頁'
    if not (root / 'task1' / 'index.html').exists():
        absent([name], '打包成一個檔案的時候沒有這幾頁，在專案資料夾裡測')
        return
    broken = []
    for number, title in ((1, 'CPU排程'), (2, '程序同步'), (3, '頁面置換'), (4, '影片緩衝')):
        context = browser.new_context(viewport={'width': 1280, 'height': 720})
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('requestfailed', lambda request: errors.append(request.url))
        page.goto((root / ('task%d' % number) / 'index.html').as_uri())
        page.click('.play')
        page.wait_for_timeout(1500)
        words = page.inner_text('.say')
        page.click('.bench .rights')
        page.wait_for_function("document.querySelector('#about') && document.querySelector('#about').open", timeout=280000)
        if page.evaluate("document.querySelector('#about-bar [aria-current=true]').dataset.to") != 'rights':
            errors.append('按下面的素材與授權，沒有打開那一段')
        page.wait_for_function('window.READY === true', timeout=280000)
        page.go_back()
        if '© 2026 guogeng-lo' not in page.inner_text('.bench .rights'):
            errors.append('看不到作者')
        page.click('#brand')
        page.wait_for_function('window.READY === true', timeout=280000)
        home = page.evaluate("[app.mode, document.querySelectorAll('#stations [data-station]').length]")
        if title not in page.title() and home != ['home', 4] or errors or not words:
            broken.append((number, home, errors, words))
        context.close()
    check(name, not broken, broken)


def test_readme(browser):
    root = PAGE.parent
    if not (root / 'README.md').exists():
        absent(['網站、package.json和CHANGELOG寫的版本一樣', 'README測試紀錄的19個連結打開都是那一題，結果和表格一樣'], '這個版本裡沒有README和CHANGELOG，在原始碼裡測')
        return
    rows = re.findall(r'^\| \[(.+?)\]\(https://[^)]+?/(task\d/(?:deadlock\.html)?)(\?[^)]+)\) \| (.+?) \| (.+?) \|', (root / 'README.md').read_text(encoding='utf-8'), re.M)
    wrong = []
    for name, folder, query, _, said_result in rows:
        context = browser.new_context(viewport={'width': 1280, 'height': 720})
        page = context.new_page()
        page.goto((root / (folder if folder.endswith('.html') else folder + 'index.html')).as_uri() + query)
        got = page.evaluate("""folder => {
          if (folder.includes('deadlock')) { labs.lock.go(99); const say = document.querySelector('.say').innerText; return [labs.lock.state.order.length ? '' : '順序沒有讀到', say.includes('死結') ? '死結' : say.includes('每個都做完了') ? '都做完' : say]; }
          if (folder === 'task1/') { const lab = labs.cpu; Object.assign(lab.state, { begun: true, time: lab.results()[0].total }); lab.layout(); return [document.querySelector('.sum b').textContent.replace('平均等', '平均').replace('秒', '')]; }
          const next = [...document.querySelectorAll('.transport button')].find(node => node.textContent === '下一步');
          if (folder === 'task4/') { for (let i = 0; i < 60 && !next.disabled; i++) next.click(); return [[...document.querySelectorAll('.facts')].map(node => node.innerText.replace(/途中轉圈|途中等|播完/g, '').replace(/\\s+/g, '、')).join('；')]; }
          if (folder === 'task2/') { labs.sync.go(99); return ['計數器' + document.querySelector('.shared b').textContent, labs.sync.state.order.length ? '' : '順序沒有讀到']; }
          for (let i = 0; i < 60 && !next.disabled; i++) next.click();
          return labs.page.state.curve ? [3, 4].map(count => simulatePaging(labs.page.state.pages, count, 'FIFO').faults + '次') : [...document.querySelectorAll('.facts b')].map(node => node.textContent.replace('Fault ', ''));
        }""", folder)
        if '，'.join(part for part in got if part) != said_result:
            wrong.append((name, said_result, got))
        context.close()
    version = json.loads((root / 'package.json').read_text(encoding='utf-8'))['version']
    shown = re.search(r'id="version">([^<]+)<', (root / 'index.html').read_text(encoding='utf-8')).group(1)
    logged = re.search(r'^## (\d+\.\d+\.\d+)', (root / 'CHANGELOG.md').read_text(encoding='utf-8'), re.M).group(1)
    check('網站、package.json和CHANGELOG寫的版本一樣', version == shown == logged, (version, shown, logged))
    check('README測試紀錄的%d個連結打開都是那一題，結果和表格一樣' % len(rows), len(rows) == 19 and not wrong, wrong or len(rows))


CLOCK = """window.requestAnimationFrame = () => 0; window.FAKE = performance.now(); before = FAKE; app.scene.debug.renderer.render = () => {};
window.STEP = seconds => { for (let i = 0; i < Math.ceil(seconds * 1000 / 33); i++) { FAKE += 33; loop(FAKE); } };
window.SETTLE = () => { let t = 0; while ((guide.busy || guide.tweens.length || app.scene.moving) && t < 60) { STEP(.25); t += .25; } layout(); app.scene.setRegion(sceneArea(), true); STEP(.5); return t; };
window.AT = name => { const index = guide.steps.findIndex(step => step.name === name); if (index < 0) throw new Error('沒有「' + name + '」這一步'); return index; };
window.GO = name => { toStep(AT(name), true); SETTLE(); };
window.TERMS = ''; new MutationObserver(() => { const text = document.querySelector('#guide').innerText; if (!window.TERMS && /FCFS|SJF|排程|甘特/.test(text)) window.TERMS = text; }).observe(document.querySelector('#guide'), { childList: true, subtree: true, characterData: true });
window.PRESS = text => { const button = [...document.querySelectorAll('#acts button')].find(node => node.textContent === text); if (!button) throw new Error('沒有「' + text + '」這個按鈕'); button.click(); };
window.HIT = text => { const button = [...document.querySelectorAll('#acts button')].find(node => node.textContent.includes(text) && !node.disabled); if (!button) throw new Error('沒有「' + text + '」這個按鈕，現在有' + document.querySelector('#acts').innerText); button.click(); };"""
MAIN = "const list = document.querySelectorAll('#acts .main'); if (list.length !== 1) throw new Error('橘色按鈕有' + list.length + '個'); list[0].click(); SETTLE();"


TAGS = "return [...document.querySelectorAll('.row-tag.on')].map(node => node.innerText.replace(/\\n/g, ' '))"
ORDERS = list(itertools.permutations(('P1', 'P2', 'P3')))


def said(page):
    return (page.text('#say') + '｜' + page.text('#note')).replace('\u00a0', ' ')


def pins(page):
    return page.run("STEP(.2); return Object.fromEntries([...document.querySelectorAll('.pin.on')].map(node => [node.dataset.id, node.lastChild.textContent]))")


def test_answer(browser):
    page = Page(browser, 1280, 720, '?station=cpu')
    page.run(CLOCK)
    lost, tried, unnamed = [], [], []
    for order in ORDERS:
        page.run("GO('換你排'); reorder(value);", list(order))
        page.run(MAIN)
        want = page.run('return trim(simulateManual(CPU_JOBS, value.slice(0, 2)).avgWaiting)', list(order))
        best = want == '3'
        first = (said(page), page.run(TAGS))
        buttons = page.run("return [...document.querySelectorAll('#acts button')].map(node => node.textContent)")
        if (not best) != ('再試一次' in buttons and '看看更好的排法' in buttons):
            tried.append((order, buttons))
        seen = []
        while page.run('return guide.step.name') != 'CPU排程':
            page.run("""const quiet = [...document.querySelectorAll('#acts .quiet')].find(node => node.textContent.includes('更好的排法'));
              const right = [...document.querySelectorAll('#acts .choice')].find(node => ['一樣第30秒', '影片'].includes(node.textContent));
              (quiet || right || document.querySelector('#acts .main')).click(); SETTLE();""")
            seen.append((page.run('return guide.step.name'), page.run(TAGS), page.run('return table.state.rows.length')))
        while page.run('return guide.step.name') != '比比看':
            page.run("document.querySelector('#prev').click(); SETTLE();")
            seen.append((page.run('return guide.step.name'), page.run(TAGS), page.run('return table.state.rows.length')))
        for name, tags, rows in seen:
            mine = [tag for tag in tags if '你排的' in tag]
            if len(mine) != 1 or '平均等' + want + '秒' not in mine[0] or rows != (2 if best or name == '比比看' else 3):
                lost.append((order, want, name, tags, rows))
            if not best and name != '比比看' and not any('短的先做' in tag and '平均等3秒' in tag and '你排的' not in tag for tag in tags):
                unnamed.append((order, name, tags))
        last = (said(page), page.run(TAGS))
        if last != first:
            lost.append((order, '退回來不一樣', first, last))
        page.run("document.querySelector('#prev').click(); SETTLE();")
        if page.run('return table.state.order.join()') != ','.join(order):
            lost.append((order, '再退一步，順序變了', page.run('return table.state.order.join()')))
        page.run("GO('平均');")
        page.run(MAIN)
        if page.run('return table.state.order.join()') != ','.join(order):
            lost.append((order, '回去看平均再回來，順序變了'))
    check('P0-5 6種順序往下看到最後再一路退回來，使用者的順序、平均、標籤都沒有被換掉', not lost, lost)
    check('P0-5 還不是最好的時候，可以選再試一次或看看更好的排法', not tried, tried)
    check('P0-5 更好的排法另外放一把尺，標「短的先做」，不會標成使用者排的', not unnamed, unnamed)
    check('P0-5 沒有程式錯誤', page.errors == [], page.errors)
    page.close()


def test_loading(browser):
    wrong = []
    for button, want in (('#start', ['guide', 'intro']), ('#stations [data-station=page]', ['guide', 'page']), ('#stations [data-lab=sync]', ['lab', 'sync']), ('#to-lab', ['lab', 'cpu'])):
        context = browser.new_context(viewport={'width': 1280, 'height': 720})
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        def slow(route):
            page.wait_for_timeout(2500)
            route.continue_()
        page.route('**/scene/assets/6.js', slow)
        page.goto(URL, timeout=120000, wait_until='commit')
        page.wait_for_function("document.body && document.body.classList.contains('shown')", timeout=120000)
        early = page.evaluate("[window.READY !== true, document.querySelector('#start').textContent]")
        page.click(button)
        page.wait_for_function('window.READY === true', timeout=280000)
        got = page.evaluate('[app.mode, app.station]')
        split = (PAGE.parent / 'scene').exists()
        if got != want or errors or (split and (not early[0] or '準備中' not in early[1])):
            wrong.append((button, early, got, errors))
        context.close()
    check('3D還在準備就先按：按鈕寫著準備中，好了會自己打開剛才按的地方', not wrong, wrong)


def sign(page, name):
    at = page.run("const box = document.querySelector('#small [data-about=' + value + ']').getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]", name)
    page.page.mouse.move(*at)
    page.page.wait_for_timeout(350)
    page.page.mouse.click(*at)
    page.page.wait_for_timeout(150)


def test_about(browser):
    OPEN = "return document.querySelector('#about').open"
    PAGE_NOW = "return document.querySelector('#about-bar [aria-current=true]').dataset.to"
    STATE = "return [document.querySelector('#about').open, app.mode, app.station, location.search]"
    page = Page(browser, 1280, 720)
    page.run("app.clock = 99;")
    start = page.run(STATE)
    sign(page, 'making')
    titles = page.run("return [...document.querySelectorAll('#making h2')].map(node => node.textContent)")
    check('幕後製作照順序有五段', titles == ['為什麼做這個？', '這台電腦怎麼做的？', '從第一版到現在', '怎麼知道模擬結果是對的？', '更新紀錄'] and page.run(PAGE_NOW) == 'making' and '光看文字和圖表，很難想像' in page.text('#about-why'), titles)
    wrong = []
    for part in ('made', 'then', 'right', 'log', 'why'):
        page.page.click('#parts [data-jump=%s]' % part)
        page.page.wait_for_timeout(1300)
        seen = page.run("const box = document.querySelector('#about-' + value).getBoundingClientRect(), view = document.querySelector('#story').getBoundingClientRect(); return [box.top < view.top + 40 && box.bottom > view.top || value === 'log' && box.top < view.bottom, document.querySelector('#parts [aria-current=true]').dataset.jump]", part)
        if seen != [True, part]:
            wrong.append((part, seen))
    check('上面的快速導覽五個都會到那一段，也會標出現在看到哪裡', not wrong, wrong)
    page.run("fetchFilm(); for (const img of document.querySelectorAll('#story img')) img.loading = 'eager';")
    page.page.wait_for_function("[...document.querySelectorAll('#story img')].every(img => img.complete && img.naturalWidth > 0)", timeout=20000)
    check('每一張圖都載得到，除了拆解動畫中間的過程，都有替代文字', page.run("return [...document.querySelectorAll('#story img')].filter(img => img.alt.length < 5).every(img => img.parentNode.classList.contains('film')) && document.querySelectorAll('.film img[alt=\"\"]').length === 23"))
    FRAME = "return [[...document.querySelectorAll('.film img')].findIndex(img => img.classList.contains('on')), [...document.querySelectorAll('.film img')].filter(img => getComputedStyle(img).visibility === 'visible').length, document.querySelector('#open').classList.contains('apart')]"
    page.page.click('[data-pull="0"]')
    page.page.wait_for_timeout(2600)
    shut = page.run(FRAME)
    page.page.click('[data-pull="23"]')
    page.page.wait_for_timeout(2600)
    apart = page.run(FRAME)
    page.page.focus('#open input')
    for _ in range(5):
        page.page.keyboard.press('ArrowLeft')
    check('主機可以合起來、拆開，也可以用鍵盤慢慢拉', (shut, apart, page.run(FRAME)) == ([0, 1, False], [23, 1, True], [18, 1, False]), (shut, apart, page.run(FRAME)))
    page.run("showFrame(23); document.querySelector('#open').scrollIntoView({ block: 'center' });")
    page.page.wait_for_timeout(200)
    box = page.run("const box = document.querySelector('.film').getBoundingClientRect(); return [box.left, box.top + box.height / 2, box.width]")
    page.page.mouse.move(box[0] + box[2] * .2, box[1])
    page.page.mouse.down()
    page.page.mouse.move(box[0] + box[2] * .5, box[1], steps=6)
    middle = page.run(FRAME)
    page.page.mouse.move(box[0] + box[2] * .98, box[1], steps=6)
    page.page.mouse.up()
    whole = page.run(FRAME)
    page.page.mouse.move(box[0] + box[2] * .3, box[1])
    check('直接在圖上往右拖會裝回去，放開就停在那裡，滑桿也跟著走', 10 < middle[0] < 16 and whole == [0, 1, False] and page.run(FRAME) == whole and page.run("return document.querySelector('#open input').value") == '0', (middle, whole, page.run(FRAME)))
    rows = page.run("return [...document.querySelectorAll('#sums tbody tr')].map(row => [...row.querySelectorAll('td')].slice(1, 3).map(cell => cell.textContent))")
    check('八個經典例題，當場算的都跟參考答案一樣', len(rows) == 8 and all(one == two for one, two in rows), rows)
    links = page.run("return [...document.querySelectorAll('#sums a')].map(node => node.getAttribute('href'))")
    page.page.click('#shut')
    page.page.wait_for_timeout(300)
    check('按關閉就回到首頁，網址也回來', page.run(STATE) == start, (start, page.run(STATE)))
    sign(page, 'rights')
    page.page.wait_for_timeout(200)
    words = page.text('#rights')
    check('首頁的「素材與授權」直接到那一頁', page.run(PAGE_NOW) == 'rights' and page.run("return document.querySelector('#making').hidden && document.querySelector('#use').getBoundingClientRect().bottom <= innerHeight"))
    names = page.run("return [...document.querySelectorAll('#about-parts li')].map(item => [item.querySelector('b').textContent, item.querySelectorAll('span').length, [...item.querySelectorAll('a')].some(link => link.textContent === '來源' && link.href.startsWith('https://')), item.querySelector('p').textContent.length > 5])")
    check('七個素材都有名稱、作者、授權、來源和修改說明', len(names) == 7 and all(count == 3 and link and note for _, count, link, note in names) and all(word in words for word in ('Daniel Cardona', 'CC BY 4.0', 'Kenney', 'Lucide', 'IBM Plex Sans TC', 'three.js')), names)
    check('寫清楚可以怎麼用、哪些要先同意，也不影響第三方素材的授權', all(word in words for word in ('© 2026 guogeng-lo. All Rights Reserved.', '歡迎分享本站連結', '未經事先書面同意', 'LICENSE.txt', '不影響這些授權原本給你的權利')), words)
    with page.page.expect_popup() as opened:
        page.page.click('#use [data-file=license]')
    opened.value.wait_for_load_state()
    terms = opened.value.inner_text('body')
    opened.value.close()
    check('按LICENSE.txt就看得到完整條款，和網站寫的一樣', all(word in terms for word in ('著作權聲明與使用條款', '© 2026 guogeng-lo. All Rights Reserved.', '請先取得書面同意', '「OS：幕後」，guogeng-lo')) and page.text('#cite q') in terms and page.text('#cite p') == '建議引用格式', terms[:200])
    page.page.keyboard.press('Escape')
    page.page.wait_for_timeout(300)
    escaped = page.run(STATE)
    sign(page, 'making')
    page.page.wait_for_timeout(200)
    page.page.go_back()
    page.page.wait_for_timeout(400)
    check('按Esc或瀏覽器的上一頁都關得掉，還留在首頁', escaped == start and page.run(STATE) == start, (escaped, page.run(STATE)))
    page.run("openLab('page'); labs.page.load({ pages: [1, 2, 3, 1], frames: 2, algo: 'FIFO' });")
    inside = page.run(STATE)
    page.page.click('#lab-page .rights')
    page.page.wait_for_timeout(200)
    opened = page.run(OPEN)
    page.page.click('#shut')
    page.page.wait_for_timeout(400)
    back = page.run(STATE)
    page.page.go_back()
    page.page.wait_for_timeout(400)
    check('在自由實驗打開再關，題目還在；再按上一頁就回首頁，網址不會留著題目', opened and back == inside and page.run(STATE) == start, (inside, back, page.run(STATE)))
    LOOK = "const box = document.querySelector('#small div'), look = getComputedStyle(box); return [look.animationName, new DOMMatrix(look.transform).f, document.body.classList.contains('bar')]"
    page.page.mouse.move(300, 300)
    page.page.wait_for_timeout(300)
    high = []
    for _ in range(9):
        high.append(page.run(LOOK)[1])
        page.page.wait_for_timeout(400)
    at = page.run("const box = document.querySelector('#small span').getBoundingClientRect(); return [box.left + 20, box.top + 8]")
    page.page.mouse.move(*at)
    page.page.wait_for_timeout(300)
    still = [page.run(LOOK)[1]]
    page.page.wait_for_timeout(500)
    still.append(page.run(LOOK)[1])
    check('首頁的署名慢慢上下飄，滑鼠移過去就停住', max(high) - min(high) > 4 and max(high) <= 3 and min(high) >= -6 and still[0] == still[1], (high, still))
    page.page.mouse.move(300, 300)
    check('作者證明的代碼在網頁裡', page.run("return /^sha256:[0-9a-f]{64}$/.test(document.querySelector('meta[name=proof]').content)"))
    wrong = []
    for width, height in ((320, 568), (375, 667), (768, 1024), (844, 390), (1024, 1366), (1920, 1080)):
        page.page.set_viewport_size({'width': width, 'height': height})
        for name in ('making', 'rights'):
            page.run("openAbout(value)", name)
            page.page.wait_for_timeout(150)
            wrong += page.run("""const out = [], view = document.querySelector('#story'), shut = document.querySelector('#shut').getBoundingClientRect();
              if (view.scrollWidth > view.clientWidth + 1) out.push([innerWidth, '左右超出去']);
              for (const node of document.querySelectorAll('#story article:not([hidden]) :is(p, h2, h3, li, td, th, dd, button, a)')) { const box = node.getBoundingClientRect(); if (box.width && box.right > innerWidth + 1) out.push([innerWidth, node.textContent.slice(0, 12), '超出畫面']); }
              for (const node of document.querySelectorAll('#about-bar nav button')) { const box = node.getBoundingClientRect(); if (node.closest('[hidden]')) continue; if (!box.width || box.height < 20 || parseFloat(getComputedStyle(node).fontSize) < 12 || box.right > innerWidth || (box.right > shut.left && box.top < shut.bottom && box.bottom > shut.top)) out.push([innerWidth, node.textContent, '看不到或被關閉擋住']); }
              return out""")
        page.run("closeAbout();")
        page.page.wait_for_timeout(300)
        look = page.run(LOOK)
        if look[2] != (width < 1240) or (look[0] == 'float') == look[2]:
            wrong.append((width, look, '署名的樣子不對'))
    check('幕後製作和素材與授權在6種大小都放得下，不會左右捲動；署名在大畫面會飄，小畫面是最下面一條', not wrong, wrong)
    check('幕後製作、素材與授權沒有程式錯誤', page.errors == [], page.errors)
    page.close()
    wrong = []
    for link in links:
        page = Page(browser, 1280, 720, link)
        if page.run("return app.mode") != 'lab' or page.errors or link.split('algo=')[1].split('&')[0] not in page.run("return location.search"):
            wrong.append(link)
        page.close()
    check('八個「打開這一題」都打得開', len(links) == 8 and not wrong, wrong)
    page = Page(browser, 1280, 720, '?about=rights')
    check('別的頁面連過來，會直接打開素材與授權', page.run(OPEN) and page.run(PAGE_NOW) == 'rights')
    page.close()


def test_home(browser):
    page = Page(browser, 1280, 720)
    if page.page.is_visible('#lost'):
        check('這台電腦開得起來3D', False, '後面的教學測試沒有跑')
        return
    page.run(CLOCK)
    check('首頁只有一個橘色按鈕，四站照01到04排', page.page.locator('#start:visible').count() == 1 and page.run("return [...document.querySelectorAll('#stations [data-station]')].map(node => node.dataset.station + node.querySelector('i').textContent).join()") == 'cpu01,sync02,page03,stream04')
    glow = "const node = document.querySelector('#start rect:last-child'), look = getComputedStyle(node); return [look.animationName, look.animationIterationCount, parseFloat(look.strokeDashoffset)]"
    first = page.run(glow)
    page.page.wait_for_timeout(700)
    then = page.run(glow)
    check('「打開主機」的外圈一直有一道光慢慢繞', first[:2] == ['lap', 'infinite'] and first[2] != then[2], (first, then))
    check('第一次來會寫從這裡開始', '從這裡開始' in page.text('#hero-text') and page.text('#start') == '打開主機')
    seen = page.run("""const list = []; app.clock = 8; for (let i = 0; i < 90; i++) { STEP(.33); list.push(app.clock); } return list""")
    check('螢幕上的進度用真的速度走，做完就停，不會倒退', all(b >= a for a, b in zip(seen, seen[1:])) and seen[-1] == 30 and abs(seen[10] - seen[0] - 3.3) < .2, seen[:12])
    wrong = []
    for name, words, part in (('cpu', '誰該先做', 'pumpFar'), ('sync', '結果只有1', ['pumpFar', 'ramFar']), ('page', '反而可能更慢', ['ramFar', 'ssdFar']), ('stream', '影片又在轉圈圈', None)):
        page.run("document.querySelector('#stations [data-station=' + value + ']').dispatchEvent(new PointerEvent('pointerenter')); STEP(1.5)", name)
        state = page.run("return [document.querySelector('#ask').textContent, app.scene.debug.st.hover, app.camera]")
        hint = page.run("return document.querySelector('#hint').classList.contains('on') ? document.querySelector('#hint').textContent : ''")
        film = page.run('return app.scene.showing()')
        if words not in state[0] or state[1] != part or not state[2].startswith('lean') or not hint or (part is None) != (state[2] == 'leanFilm') or (part is None) != film:
            wrong.append((name, state, hint))
        page.run("document.querySelector('#stations [data-station=' + value + ']').dispatchEvent(new PointerEvent('pointerleave')); STEP(1.5)", name)
        if '同時開啟好幾個程式' not in page.text('#ask') or page.run('return app.camera') != 'home':
            wrong.append((name, '沒有換回來'))
    check('滑到每一站，問題會換掉、鏡頭會轉過去、寫出是什麼，離開就回來。會用到的零件一起亮，第4站是轉到螢幕、換成停住的影片', not wrong, wrong)
    page.close()

    page = Page(browser, 1280, 720, reduced_motion='reduce')
    page.run(CLOCK)
    page.run('STEP(4)')
    ring = page.run("const look = node => getComputedStyle(document.querySelector(node)); return [look('#start rect:last-child').display, look('#start .ring').display, Number(look('#start .ring').opacity) > .5, look('#small div').animationName]")
    check('系統設定減少動態時，按鈕外圈亮著但不會動，署名和螢幕也不會動', ring == ['none', 'inline', True, 'none'] and page.run('return app.clock') == 16, (ring, page.run('return app.clock')))
    page.close()

    cut = []
    for width, height in ((1280, 720), (1366, 768), (1440, 900), (1920, 1080), (2560, 1080), (390, 844), (320, 568), (844, 390), (667, 375), (768, 1024), (800, 600), (1024, 768), (1280, 1024), (1280, 800), (375, 667)):
        page = Page(browser, width, height)
        page.run(CLOCK)
        cut += page.run("""STEP(.5); const box = name => document.querySelector(name).getBoundingClientRect(), bad = [], size = innerWidth + 'x' + innerHeight;
          const start = box('#start'), strip = box('#stations');
          if (start.bottom > strip.top || start.right > innerWidth || box('#invite').right > innerWidth) bad.push([size, '文字或按鈕超出去']);
          const { THREE, G } = app.scene.debug;
          const reach = (name, side) => { const b = new THREE.Box3().setFromObject(G[name]), out = []; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) out.push(app.scene.project(new THREE.Vector3(x, y, z))); return out; };
          for (const name of ['KbCase', 'Mouse', 'Screen']) for (const p of reach(name)) if (p.x < -2 || p.x > innerWidth + 2 || p.y > strip.top + 4) { bad.push([size, name, Math.round(p.x), Math.round(p.y), Math.round(strip.top)]); break; }
          const card = box('#small div');
          const points = name => { const out = []; G[name].updateWorldMatrix(true, true); G[name].traverse(part => { const list = part.isMesh && part.geometry.attributes.position; for (let i = 0; list && i < list.count; i += 3) out.push(app.scene.project(new THREE.Vector3().fromBufferAttribute(list, i).applyMatrix4(part.matrixWorld))); }); return out; };
          if (!document.body.classList.contains('bar')) for (const name of ['KbCase', 'Mouse']) { const over = Math.max(...points(name).filter(p => p.x > card.left).map(p => p.y - card.top)); if (over > -1) bad.push([size, '署名擋到' + name, over]); }
          const desk = new THREE.Box3().setFromObject(G.Desk), [far, near] = [desk.min.x, desk.max.x].map(x => app.scene.project(new THREE.Vector3(x, desk.max.y, desk.max.z))), front = near.y + (far.y - near.y) * (innerWidth - near.x) / (far.x - near.x);
          if (innerWidth / innerHeight > .9 && front < strip.top - 16) bad.push([size, '看得到桌子前緣下面', Math.round(front), Math.round(strip.top)]);
          const pad = new THREE.Box3().setFromObject(G.Pad), lead = app.scene.project(new THREE.Vector3(pad.min.x, pad.max.y, pad.min.z)), line = document.createRange(); line.selectNodeContents(document.querySelector('#first')); const first = line.getBoundingClientRect();
          if (first.width && first.bottom > lead.y && first.right > lead.x) bad.push([size, '小字壓到桌墊']);
          const text = box('#hero-text'); const words = document.createRange(); words.selectNodeContents(document.querySelector('#hero h1')); const edge = Math.max(...[...words.getClientRects()].map(r => r.right));
          if (innerWidth / innerHeight > .9 && innerWidth >= 760) for (const p of reach('Screen')) if (p.x < edge) { bad.push([size, '螢幕蓋到標題']); break; }
          return bad""")
        page.close()
    check('15種畫面大小：標題、按鈕、螢幕、鍵盤、滑鼠都完整露出來，看不到桌子下面', not cut, cut)


def test_choose(browser):
    WAIT = "[...document.querySelectorAll('#pins .plate.on, #wait.on')].map(node => node.textContent)"
    wrong, soon, same = [], [], []
    for width, height, quiet in ((1280, 720, False), (375, 667, False), (844, 390, False), (1280, 720, True)):
        size = '%d×%d%s' % (width, height, '，減少動態' if quiet else '')
        for order, (text, name, burst) in enumerate((('影片24秒', '影片', 24), ('圖片3秒', '圖片', 3), ('解壓縮3秒', '解壓縮', 3))):
            page = Page(browser, width, height, **({'reduced_motion': 'reduce'} if quiet else {}))
            page.run(CLOCK + "window.HIT = text => { const button = [...document.querySelectorAll('#acts button')].find(node => node.textContent.includes(text) && !node.disabled); if (!button) throw new Error('沒有「' + text + '」'); button.click(); };")
            page.run("window.PRESSED = 0; document.addEventListener('click', () => PRESSED++, true); openStation('cpu'); STEP(.2);")
            start = page.run("return [document.querySelector('#say').textContent, [...document.querySelectorAll('#acts button:not([disabled])')].map(node => node.textContent), app.scene.work(), PRESSED]")
            if '你會先做哪一件' not in start[0] or start[1] != ['影片24秒', '圖片3秒', '解壓縮3秒', '直接看電腦怎麼排'] or start[2] != [[0, 0, 0], [1, 1, 1]] or start[3] != 0:
                soon.append((size, start))
            seen = page.run("HIT(value); const seen = []; for (let i = 0; i < 900 && guide.busy; i++) { STEP(.03); const now = app.scene.work(); seen.push([...now[0].map(n => Math.round(n * 100) / 100), ...now[1], " + WAIT + ".join()]); } SETTLE(); return seen.length ? seen : [[...app.scene.work()[0], ...app.scene.work()[1], '']]", text)
            other = [i for i in range(3) if i != order]
            moved = [any(row[i] > 0 for row in seen) for i in range(3)]
            running = {i for row in seen for i in range(3) if row[3 + i] == 0}
            end = page.run("return [document.querySelector('#say').textContent, document.querySelector('#note').textContent, app.scene.work(), [...document.querySelectorAll('#acts button')].map(node => node.textContent)]")
            if not moved[order] or any(moved[i] for i in other) or (not quiet and running != {order}):
                wrong.append((size, name, '螢幕上做的不是他選的', moved, sorted(running)))
            if name == '影片':
                if '為什麼等了24秒' not in end[0] or '影片先做24秒，這段時間另外兩個都得等。你和電腦原本排的一樣' not in end[1] or end[3] != ['去問CPU']:
                    same.append((size, end))
            else:
                if end[0] != name + '3秒就完成了' or end[1] != '這3秒裡，另外兩個都在等。' or end[2][0] != [1 if i == order else 0 for i in range(3)] or end[3] != ['看電腦原本怎麼排']:
                    wrong.append((size, name, end))
                if not quiet and not any('等了3秒,等了3秒' == row[6] for row in seen):
                    wrong.append((size, name, '沒有寫另外兩個等了幾秒', seen[-1]))
                told = page.run("HIT('看電腦原本怎麼排'); const hint = document.querySelector('#say').textContent; SETTLE(); return [hint, document.querySelector('#say').textContent, document.querySelector('#note').textContent, app.scene.work()[0]]")
                if (not quiet and '這次照電腦的順序' not in told[0]) or '為什麼等了24秒' not in told[1] or '電腦照清單順序，先做影片' not in told[2] or told[3] != [1, 0, 0]:
                    wrong.append((size, name, '沒有接回原本的順序', told))
            page.run("toStep(AT('換你排')); SETTLE();")
            later = [page.run("return document.querySelector('#note').textContent"), page.run('return [guide.sortable, table.state.order.join()]')]
            if ('一開始你先做' + name in later[0]) != (name != '影片') or later[1] != [True, 'P1,P2,P3']:
                wrong.append((size, name, '後面排順序的時候', later))
            page.run("toStep(0, true); SETTLE();")
            back = page.run("return [document.querySelector('#say').textContent, document.querySelector('#again').hidden, app.scene.work()[0]]")
            if '為什麼等了24秒' not in back[0] or back[2] != [1, 0, 0] or page.errors:
                wrong.append((size, name, '退回來', back, page.errors))
            page.close()
    check('第1站一進去就可以選，不用先按別的，三件事的名稱和時間都寫在按鈕上，螢幕上三件都還在排隊', not soon, soon)
    check('選哪一個，螢幕上就只有那一個在做，另外兩個真的停在0；選短的說完成了、另外兩個在等，再接回電腦原本的順序', not wrong, wrong)
    check('選影片的人跟電腦原本排的一樣，直接接下去，不用再看一次', not same, same)
    page = Page(browser, 1280, 720)
    page.run(CLOCK)
    got = page.run("""app.done.intro = true; openStation('cpu'); SETTLE(); const click = text => { const node = [...document.querySelectorAll('#acts button')].find(item => item.textContent === text); if (node) node.click(); return Boolean(node); };
      click('圖片3秒'); STEP(.5); const twice = click('圖片3秒'); SETTLE(); click('看電腦原本怎麼排'); SETTLE(); const names = [document.querySelector('#count').textContent]; click('把CPU拿到桌上看'); const took = SETTLE(); names.push(guide.step.name, document.querySelector('#count').textContent); document.querySelector('#prev').click(); SETTLE(); names.push(guide.step.name); return [twice, took, names]""")
    check('剛從認識主機過來的人不用再看一次CPU特寫，直接拿到桌上，3.5秒內講下一句；上一步也退得回選的那一步', got[0] is False and got[1] < 3.5 and got[2] == ['1／12', '一張圖片', '2／12', '先選一個'] and page.errors == [], got)
    page.close()


def test_guide(browser):
    page = Page(browser, 1280, 720)
    page.run(CLOCK)
    page.run("openStation('cpu'); SETTLE(); HIT('直接看電腦怎麼排'); STEP(4.2);")
    half = (page.text('#wait'), page.run("return document.querySelector('#wait').classList.contains('on')"))
    page.run('SETTLE()')
    check('第1站從螢幕開始：直接看電腦怎麼排，等到第24秒才問為什麼，也說了同時到的照清單順序', half[1] and half[0].startswith('等了') and page.text('#wait') == '等了24秒' and '為什麼等了24秒' in said(page) and '三個同時排進來，這次電腦照清單順序，先做影片' in said(page), (half, page.text('#wait'), said(page)))
    page.run("document.querySelector('#acts .main').click(); STEP(4);")
    check('介紹CPU，不說CPU只能做一件事', '執行程式的指令' in said(page) and '只能做一件' not in said(page), said(page))
    waits = page.run("STEP(12); return [guide.step.name, [...document.querySelectorAll('#acts button')].map(node => node.textContent)]")
    check('介紹完停在這裡，等多久都不會自己換，按「拿到桌上看」才接到桌上', waits == ['CPU', ['拿到桌上看']], waits)
    page.run("document.querySelector('#acts .main').click(); STEP(.1);")
    took = page.run('return SETTLE()')
    check('停下來之後才說這裡用一個核心的模型，也說了只是示範，開著的電腦不能拔', page.run('return guide.step.name') == '一張圖片' and all(word in said(page) for word in ('只有一個核心', '示範', '不能拔')), said(page))
    check('CPU移到桌上不超過4秒，之後主機裡那顆就不在了', took < 4 and page.run('return app.scene.stage.state.chip === 1 && app.scene.debug.G.CPU.visible === false'), took)
    shown = "return app.scene.stage.piles.filter(pile => pile.drop > 0 && pile.born > 0).map(pile => pile.job.id + pile.job.burst).join()"
    check('一開始桌上沒有方塊，只有一張圖片', page.run('STEP(.1); return app.scene.stage.state.photo === 1') and page.run(shown) == '', page.run(shown))
    page.run("const at = app.scene.anchor('@photo'); document.querySelector('#c').dispatchEvent(new PointerEvent('pointerdown', { clientX: at.x, clientY: at.y + 50, bubbles: true, cancelable: true })); SETTLE();")
    check('直接點圖片，變成3顆方塊，影片和解壓縮還沒出現', page.run(shown) == 'P23', page.run(shown))
    DRAG = """const c = document.querySelector('#c'); const from = app.scene.anchor('@P2'), to = value ? app.scene.project(app.scene.stage.world(app.scene.stage.layout.chip.u, 1, app.scene.stage.layout.chip.v)) : { x: innerWidth * .5, y: innerHeight * .6 };
      const send = (node, type, x, y) => node.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true }));
      send(c, 'pointerdown', from.x, from.y + 26); for (let i = 1; i <= 6; i++) { send(window, 'pointermove', from.x + (to.x - from.x) * i / 6, from.y + 26 + (to.y - from.y - 26) * i / 6); STEP(.04); }
      const held = table.state.grip !== null; send(window, 'pointerup', to.x, to.y); SETTLE(); STEP(.1); return [held, table.state.hand.done, table.state.grip];"""
    away, onto = page.run(DRAG, False), page.run(DRAG, True)
    check('可以把方塊拿起來放到CPU上，放別的地方會自己回去、不算；第一顆自己放，後面兩顆接著做', away == [True, 0, None] and onto == [True, 3, None], (away, onto))
    seen = page.run("""toStep(AT('一顆1秒')); SETTLE(); document.querySelector('#acts .main').click(); const list = []; for (let i = 0; i < 120 && guide.busy; i++) { STEP(.1); const now = document.querySelector('#photo-name').textContent; if (list.at(-1) !== now) list.push(now); } STEP(.1); return [list, document.querySelector('#hand').textContent]""")
    check('圖片從33%、67%到100%，尺上剛好3格', [name for name in seen[0] if name in ('圖片好了33%', '圖片好了67%', '圖片好了100%')] == ['圖片好了33%', '圖片好了67%', '圖片好了100%'] and seen[1] == '第3秒', seen)
    page.run(MAIN)
    check('影片進場之後，三堆方塊是24、3、3顆', page.run(shown) == 'P124,P23,P33' and pins(page) == {'P1': '24秒', 'P2': '3秒', 'P3': '3秒'}, (page.run(shown), pins(page)))
    page.run(MAIN)
    check('猜之前都還沒有出現FCFS、SJF、排程、甘特圖', page.run('STEP(.2); return guide.step.name') == '猜猜看' and not page.run('return window.TERMS'), page.run('return window.TERMS'))
    before = (page.text('#flag'), page.run("return document.querySelectorAll('#acts .main').length"), page.text('#acts'))
    check('還沒猜的時候寫「拖我猜時間」，沒有橘色按鈕，另外可以直接看結果', before == ('拖我猜時間', 0, '直接看結果'), before)
    page.run("STEP(.2); const box = document.querySelector('#flag').getBoundingClientRect(); window.FLAG = [box.left + box.width / 2, box.top + 8];")
    page.run("""const at = app.scene.anchor('@foot20'); const send = (type, x, y) => (type === 'pointerdown' ? document.querySelector('#flag') : window).dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true }));
      send('pointerdown', FLAG[0], FLAG[1]); send('pointermove', at.x, FLAG[1]); send('pointerup', at.x, FLAG[1]); STEP(.1);""")
    guess = page.run('return guide.flag')
    check('可以把牌子拖到自己猜的秒數，猜完才出現橘色按鈕', guess == 20 and page.text('#flag') == '你猜第20秒' and page.run("return document.querySelectorAll('#acts .main').length") == 1, (guess, page.text('#flag')))
    page.run("setFlag(20); document.querySelector('#acts .main').click(); STEP(1.4); table.state.time = 13.2; STEP(.05);")
    check('做到一半：影片正在做，另外兩個在等', pins(page)['P1'] == '正在做' and pins(page)['P2'].startswith('等了1'), pins(page))
    page.run('SETTLE()')
    check('做完會告訴你差幾秒：第27秒，猜20差7秒', '第27秒' in said(page) and '差了7秒' in said(page), said(page))
    check('先來先做做完：等了0、24、27秒', pins(page) == {'P1': '等了0秒', 'P2': '等了24秒', 'P3': '等了27秒'}, pins(page))
    check('尺上每一顆方塊的位置都和排程結果一樣', page.run("""const stage = app.scene.stage, m = new app.scene.debug.THREE.Matrix4(); stage.refresh(); let bad = 0;
      for (const pile of stage.piles) table.state.plan.seconds[pile.job.id].forEach((second, i) => { pile.mesh.getMatrixAt(i, m); if (Math.abs(m.elements[12] - (-15 + second + .5)) > .01) bad++; }); return bad""") == 0)
    page.run(MAIN)
    lines = page.run("STEP(.2); return [...document.querySelectorAll('.dim.on')].map(node => node.textContent)")
    check('平均那一步先畫出三條等待的線', lines == ['影片不用等', '圖片等24秒', '解壓縮等27秒'], lines)
    traced = page.run("""const out = []; for (const [i, id] of ['P1', 'P2', 'P3'].entries()) { document.querySelectorAll('.dim.wait')[i].dispatchEvent(new PointerEvent('pointerenter')); STEP(.05);
      const box = document.querySelector('#dims .focus'), a = app.scene.anchor('@foot0').x; out.push([id, box ? Math.round((box.getBBox().x + box.getBBox().width - a) / (app.scene.anchor('@foot10').x - a) * 10) : 0]);
      document.querySelectorAll('.dim.wait')[i].dispatchEvent(new PointerEvent('pointerleave')); STEP(.05); } return out""")
    check('指著一條線，會框出它在等的那段方塊：0、24、27秒', [item[1] for item in traced] == [0, 24, 27] or all(abs(item[1] - want) <= 1 for item, want in zip(traced, (0, 24, 27))), traced)
    page.run("document.querySelector('#acts .main').click(); STEP(2);")
    level = page.run("return [...document.querySelectorAll('.dim.wait')].map(node => node.textContent).join()")
    page.run('SETTLE()')
    lines = page.run("return [...document.querySelectorAll('.dim.on')].map(node => node.textContent)")
    check('三條線先拉成一樣長的17秒，再變回來，留下平均17秒的線', level == '17秒,17秒,17秒' and lines == ['影片不用等', '圖片等24秒', '解壓縮等27秒', '平均17秒'], (level, lines))

    page.run(MAIN)
    check('排順序的時候有目標：把平均17秒降到10秒以內', '17秒降到10秒以內' in said(page), said(page))
    for steps, want in (([('P2', -1)], 'P2,P1,P3'), ([('P3', -1), ('P3', -1)], 'P3,P2,P1'), ([('P3', 1)], 'P2,P3,P1')):
        for name, by in steps:
            page.run('shift(value[0], value[1])', [name, by])
        got = page.run('return table.state.order.join()')
        check('排順序可以一直改：' + want, got == want, got)
    page.run("reorder(['P1', 'P2', 'P3']); STEP(1);")
    page.run("""const from = app.scene.anchor('@P1'), to = app.scene.anchor('@P3'); const pin = document.querySelector('.pin[data-id=P1]'); const send = (node, type, x) => node.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: from.y + 20, bubbles: true, cancelable: true }));
      send(pin, 'pointerdown', from.x); for (let i = 1; i <= 8; i++) { send(window, 'pointermove', from.x + (to.x + 90 - from.x) * i / 8); STEP(.05); } send(window, 'pointerup', to.x + 90); STEP(1);""")
    check('用拖的把影片排到最後', page.run('return table.state.order.join()') == 'P2,P3,P1', page.run('return table.state.order.join()'))
    page.run("document.querySelector('.pin[data-id=P1]').dispatchEvent(new PointerEvent('pointerdown', { clientX: 5, clientY: 5, bubbles: true, cancelable: true })); window.dispatchEvent(new PointerEvent('pointerup', { clientX: 5, clientY: 5 })); STEP(.5);")
    check('點一下會往前移一個', page.run('return table.state.order.join()') == 'P2,P1,P3', page.run('return table.state.order.join()'))

    wrong = []
    for order in ORDERS:
        page.run("GO('換你排'); reorder(value); document.querySelector('#acts .main').click(); SETTLE();", list(order))
        want, waits = page.run("const plan = simulateManual(CPU_JOBS, value.slice(0, 2)); return [trim(plan.avgWaiting), Object.fromEntries(plan.rows.map(row => [row.id, row.waiting]))]", list(order))
        tags, words = page.run(TAGS), said(page)
        place, names = order.index('P1'), {'P2': '圖片', 'P3': '解壓縮'}
        told = ('影片放到最後' in words and max(waits['P2'], waits['P3']) < 24) if place == 2 else (names[order[0]] + '移到影片前面，它不用等' in words and waits[order[0]] == 0 and names[order[2]] + '還在影片後面' in words and waits[order[2]] == 27) if place == 1 else ('影片24秒' in words or '影片還在最前面' in words) and min(waits['P2'], waits['P3']) >= 24
        if want + '秒' not in words or len(tags) != 2 or '平均等' + want + '秒' not in tags[1] or '平均等17秒' not in tags[0] or not told or ('做到了' in words) != (want == '10'):
            wrong.append((order, want, words, tags))
    check('6種順序都算對，也說得出使用者改了什麼、為什麼變成這樣', not wrong, wrong)
    page.run("GO('換你排'); reorder(['P2', 'P3', 'P1']); document.querySelector('#acts .main').click(); SETTLE();")
    page.run(MAIN)
    choices = page.run("return [...document.querySelectorAll('#acts button')].map(node => node.textContent).join()")
    replies = []
    for text in ('會提早', '一樣第30秒', '反而更晚', '直接看答案'):
        page.run("toStep(AT('會提早做完嗎')); SETTLE(); PRESS(value); SETTLE();", text)
        replies.append(said(page))
    check('先猜會不會提早做完，可以跳過；猜錯猜對都會說是第30秒，也說了條件', choices == '會提早,一樣第30秒,反而更晚,直接看答案' and [text.split('，')[0] for text in replies[:3]] == ['沒有', '對', '沒有'] and all('第30秒' in text and '等新工作來' in text and '換工作要花時間' in text for text in replies), (choices, replies))
    page.run(MAIN)
    picked = page.run("""const out = []; for (const id of ['P2', 'P3', 'P1']) { const row = table.state.rows[0], at = app.scene.project(table.stage.world(row.start(id) - 15 + .5, .9, -4.8 + 6.3 + table.stage.ROW));
      const c = document.querySelector('#c'); c.dispatchEvent(new PointerEvent('pointermove', { clientX: at.x, clientY: at.y, bubbles: true })); STEP(.05); const boxes = document.querySelectorAll('#dims .focus').length;
      c.dispatchEvent(new PointerEvent('pointerdown', { clientX: at.x, clientY: at.y, bubbles: true, cancelable: true })); STEP(.1); out.push([document.querySelector('#say').textContent, boxes, document.querySelectorAll('#acts .main').length]); } return out""")
    check('點桌上的方塊找出誰等更久：圖片和解壓縮是少等，影片從不用等變成等6秒', [item[1:] for item in picked] == [[2, 0], [2, 0], [2, 1]] and '等24秒變成不用等' in picked[0][0] and '等27秒變成等3秒' in picked[1][0] and '現在要等6秒' in picked[2][0], picked)
    check('從這裡帶出公平性', '公不公平' in said(page), said(page))
    page.run(MAIN)
    actions = page.run("return [...document.querySelectorAll('#acts button')].map(node => node.textContent)")
    tags = page.run(TAGS)
    check('主線最後才說出CPU排程和SJF，接下來可以去第2站、看延伸或自己改題目', 'CPU排程' in said(page) and any('SJF' in tag for tag in tags) and actions == ['自己改題目玩', '延伸：短的一直來呢？', '第2站：為什麼少算了一次？'], (said(page), tags, actions))

    page.run("PRESS('延伸：短的一直來呢？'); SETTLE();")
    check('延伸：短的一直來，影片「可能」一直等不到，有說只是例子', page.run("return app.scene.stage.state.order.slice(-1)[0]") == 'P1' and '可能一直等不到' in said(page) and '當例子' in said(page) and '飢餓' in said(page), said(page))
    page.run(MAIN)
    for size, wait in ((1, 5), (2, 6), (4, 4)):
        page.run("PRESS(value + '秒'); SETTLE();", size)
        check('延伸：輪流做，一次' + str(size) + '秒，圖片第' + str(size) + '秒開始，等了' + str(wait) + '秒', '第' + str(size) + '秒就開始動' in said(page) and all(word in said(page) for word in ('大家都有進度，叫並行（Concurrency），一個核心也行', '好幾個核心真的同時做，叫平行（Parallelism）')) and pins(page)['P2'] == '等了' + str(wait) + '秒', (said(page), pins(page)))
        if size != 4:
            page.run("PRESS('換一個秒數'); STEP(.1);")
    page.run(MAIN)
    tags = page.run(TAGS)
    check('延伸：三把尺是17、3、5.67秒', len(tags) == 3 and '平均等5.67秒' in tags[2] and '一次4秒' in tags[2], tags)
    page.run("PRESS('自己改題目玩'); STEP(.3);")
    got = page.run("return [app.mode, schedule.state.jobs.map(job => job.arrival + '-' + job.burst).join(), schedule.state.algo, schedule.state.other, schedule.state.quantum]")
    check('同一題真的帶進自由實驗，直接跟學過的短的先做比', got == ['lab', '0-24,0-3,0-3', 'RR', 'SJF', 4], got)
    page.run("openStation('cpu'); GO('CPU排程'); PRESS('自己改題目玩'); STEP(.3);")
    check('從主線帶題目過去，開場問的是先來先做和短的先做', page.text('.say').startswith('先來先做和短的先做，誰等得比較少？'), page.text('.say'))

    tap(page, 'cpu', 260)
    page.page.keyboard.press('Escape')
    page.run('STEP(.8)')
    check('Esc回首頁，CPU會放回主機', page.run("return app.mode === 'home' && app.scene.debug.G.CPU.visible"))
    check('第1站：沒有程式錯誤', page.errors == [], page.errors)
    page.close()


PLACE = {'intro': '打開主機', 'open': '0+', 'cpu': '第1站', 'sync': '第2站', 'lock': '第2站延伸', 'page': '第3站', 'stream': '第4站'}


def tap(page, station, count):
    page.run('openStation(value); STEP(.2);', station)
    rng, stuck = random.Random(3), []
    for turn in range(count):
        dice, pick = rng.random(), rng.randrange(16)
        page.run("""const c = document.querySelector('#c'), area = sceneArea(); c.setPointerCapture = () => {}; const spot = { clientX: area.x + area.w * value[0], clientY: area.y + area.h * value[1], bubbles: true };
          for (const type of value[2] ? ['pointermove', 'pointerdown', 'pointerup'] : ['pointermove']) c.dispatchEvent(new PointerEvent(type, spot));
          if (app.mode !== 'guide') openStation(value[3]); STEP(.1);""", [rng.random(), rng.random(), rng.random() < .4, station])
        page.run("""const [dice, pick, station] = value, find = selector => document.querySelectorAll(selector);
          if (dice < .35) { const main = find('#acts .main')[0]; if (main && !main.textContent.includes('站：')) main.click(); }
          else if (dice < .45) find('#prev')[0].click();
          else if (dice < .62) { const list = find('#acts .choice:not([disabled]), #acts .quiet, #orders:not([hidden]) button, #causes:not([hidden]) button'); const node = list[pick % list.length]; if (node && !node.textContent.includes('自己改題目')) node.click(); }
          else if (dice < .74) { if (guide.sortable) shift(['P1', 'P2', 'P3'][pick % 3], pick % 2 ? 1 : -1); if (guide.flag !== null && guide.step.guessed) setFlag(pick * 2); if (guide.step && guide.step.touch) guide.step.touch(table.state.set === 'open' ? ['app', 'film', 'proc0', 'proc1', 'proc2', 'down', 'play', 'end0', 'end1'][pick % 9] : table.state.set === 'page' ? (pick % 3 ? 'slot' + pick % 3 : 'home1') : pick % 4 === 3 ? 'slot' + pick % 6 : 'AB'[pick % 2]); if (guide.step && guide.step.chosen) guide.step.chosen(['cpu', 'ram', 'ssd', null][pick % 4]); }
          else if (dice < .84) { if (!find('#hurry')[0].hidden) find('#hurry')[0].click(); }
          else if (dice < .92) toStep(pick % guide.steps.length, true);
          else if (dice < .95) { goHome(); STEP(.3); }
          if (app.mode !== 'guide' || app.station !== station) openStation(station);
          STEP([.05, .2, .7, 1.6][pick % 4]);""", [dice, pick, station])
        if turn % 8 == 0:
            state = page.run("""SETTLE(); return { step: guide.step.name, busy: guide.busy, main: document.querySelectorAll('#acts .main').length, all: document.querySelectorAll('#acts button:not([disabled])').length }""")
            if state['busy'] or state['main'] > 1 or not state['all']:
                stuck.append((turn, state))
    check(PLACE[station] + '隨便亂點' + str(count) + '下，每次停下來都有事可以按，橘色按鈕最多一個', not stuck, stuck)


PLATES = "return [...document.querySelectorAll('.plate.on')].map(node => node.textContent)"
PICK = "for (const who of value) { guide.step.touch(who); STEP(.4); } SETTLE();"


def test_sync(browser):
    page = Page(browser, 1280, 720)
    page.run(CLOCK)
    page.run("""window.WORDS = ''; new MutationObserver(() => { const text = document.querySelector('#guide').innerText + document.querySelector('#pins').innerText; if (!window.WORDS && /Race|Mutex|執行緒|臨界|同步|暫存器/.test(text)) window.WORDS = guide.step.name; }).observe(document.body, { childList: true, subtree: true, characterData: true });
      window.NUMBER = () => { const c = table.stage.counter, at = Math.min(Math.floor(c.state.at + 1e-6), c.state.frames.length - 1); return c.state.frames[at]; };""")
    page.run("openStation('sync'); SETTLE();")
    check('第2站先說清楚計數器做什麼：每做完一張就加1', '做完一張' in said(page) and '加1' in said(page) and page.run('return NUMBER().shared === 0 && table.stage.counter.state.photos.A === 0'), said(page))
    page.run(MAIN)
    check('兩張都做完，計數器只有1，這時還不先說原因', '只記到1張' in said(page) and page.run('return NUMBER().shared === 1 && NUMBER().gone === null && table.stage.counter.state.photos.B === 1'), said(page))
    page.run(MAIN)
    seen = []
    for number, word in enumerate(('讀取', '加1', '寫回')):
        page.run("if (!value) PRESS('看A做三步'); for (let i = 0; i < 200 && table.stage.counter.state.at < value + .5; i++) STEP(.05);", number)
        middle = page.run("const c = table.stage.counter; return [c.tiles.shared.visible, c.tiles.move.visible]")
        page.run('for (let i = 0; i < 200 && table.stage.counter.state.at < value + 1; i++) STEP(.05);', number)
        seen.append(page.run('const now = NUMBER(); return [now.shared, now.A]') + middle)
    check('讀取是抄一份走：中間的0還在，另一份移到A手上；第三步寫回去才變成1', seen == [[0, 0, True, True], [0, 1, True, False], [1, 1, True, True]], seen)

    page.run('SETTLE();')
    page.run(MAIN)
    check('有接回第1站：一個核心一次只做一步，做到一半也可能換人', '一個核心一次只做一步' in said(page) and '換另一個人' in said(page), said(page))
    orders = page.run("return listSyncOrders({ mode: 'none' }).map(item => [item.order, item.counter])")
    wrong, causes = [], []
    for order, want in orders:
        letters = ''.join('AB'[number - 1] for number in order)
        page.run("GO('加1有三步'); toStep(AT('讓它少算一次')); SETTLE();")
        page.run(PICK, letters)
        now, words = page.run('return NUMBER()'), said(page)
        broke = '只有1' in words and '不知道' in words and now['gone'] is not None
        fine = '這次是2' in words and now['gone'] is None
        if now['shared'] != want or not (broke if want == 1 else fine):
            wrong.append(('少算', letters, want, now, words))
        if want == 1:
            page.run(MAIN)
            hits = []
            for number in range(1, 7):
                page.run("guide.step.found = false; guide.step.move(value); SETTLE(); PRESS('就是第' + value + '步'); STEP(.1);", number)
                if page.run('return guide.step.found'):
                    hits.append(number)
            loads = [i + 1 for i, number in enumerate(order) if order[:i].count(number) == 0]
            if hits != [loads[1]]:
                causes.append((letters, hits, loads))
        page.run("toStep(AT('不用鎖得到2')); SETTLE();")
        page.run(PICK, letters)
        words = said(page)
        main = page.run("return document.querySelector('#acts .main').textContent")
        if ('這次是2' in words) != (want == 2) or ('還是只有1' in words) != (want == 1) or main != ('再排一次' if want == 1 else '那每次都會這麼剛好嗎？'):
            wrong.append(('排出2', letters, want, words, main))
    check('兩個挑戰各試20種順序：結果都和演算法一樣，說得出為什麼', len(orders) == 20 and not wrong, wrong)
    check('18種會少算的順序，原因都是第二個人讀得太早，選別步會有提示', not causes, causes)

    page.run("GO('加1有三步'); toStep(AT('讓它少算一次')); SETTLE(); for (const who of 'ABABA') { guide.step.touch(who); SETTLE(); }")
    shots = page.run("""const c = table.stage.counter, out = []; guide.step.touch('B'); for (const at of [5.5, 5.75, 6]) { guide.reel = null; c.state.at = at; table.stage.refresh(); const pick = tile => ({ on: tile.visible, x: +tile.position.x.toFixed(2), y: +tile.position.y.toFixed(2), z: +tile.position.z.toFixed(2) }); out.push([pick(c.tiles.shared), pick(c.tiles.move), pick(c.tiles.gone)]); } return out""")
    (old, new, _), (old2, new2, _), (last, _, gone) = shots
    check('被撞開的那個標成「被覆蓋的舊值」，外觀是灰的', page.run("GO('加1有三步'); toStep(AT('讓它少算一次')); SETTLE(); for (const who of 'ABABAB') { guide.step.touch(who); STEP(.4); } SETTLE(); const c = table.stage.counter; return c.tiles.gone.visible && c.tiles.gone.material !== c.tiles.shared.material && [...document.querySelectorAll('.plate')].some(node => node.textContent === '被覆蓋的舊值')"))
    check('第二次寫回同樣是1，也看得到新的把舊的撞開，舊的留在旁邊', new['on'] and new['y'] > old['y'] + 1 and old2['z'] > old['z'] + .5 and gone['on'] and gone['z'] > last['z'] + 3, shots)
    same = page.run("""const c = table.stage.counter; const look = at => { c.state.at = at; table.stage.refresh(); return JSON.stringify(c.group.children.map(node => !node.visible ? 0 : [1, ...node.position.toArray(), ...node.rotation.toArray().slice(0, 3), node.scale.x].map(v => typeof v === 'number' ? +v.toFixed(4) : v))); };
      const list = []; for (let at = 0; at <= 6; at += .25) list.push(at); const go = list.map(look), back = list.slice().reverse().map(look).reverse(); return go.filter((text, i) => text !== back[i]).length""")
    check('倒帶時每一刻的畫面都和往前播的時候一樣', same == 0, same)

    page.run("GO('加1有三步'); toStep(AT('讓它少算一次')); SETTLE();")
    page.run(PICK, 'ABBABA')
    page.run(MAIN)
    page.run("PRESS('直接看答案'); SETTLE();")
    page.run("toStep(AT('倒帶找原因')); SETTLE(); PRESS('就是第6步'); STEP(.1);")
    stale = [said(page)]
    for number in (5, 4, 3, 2, 1, 6):
        page.run("guide.step.move(value); SETTLE(); STEP(2);", number)
        now = page.run('return NUMBER()')
        stale.append(said(page))
        if '第' + str(number) + '步，' not in stale[-1] or '計數器是' + str(now['shared']) not in stale[-1] or '注定' in stale[-1] or '讀得太早' in stale[-1]:
            stale.append('錯在第' + str(number) + '步')
    wrong = page.run("""const seen = []; for (const order of listSyncOrders({ mode: 'none' })) { const show = rehearse('none', order.order); if (!show.lost) continue; guide.step.show = show; guide.step.found = false; Object.assign(table.stage.counter.state, { ops: show.ops, frames: show.frames });
      for (let at = 1; at <= 6; at++) { if (at === show.cause) continue; guide.step.move(at); SETTLE(); STEP(2); guide.step.judge(); const text = document.querySelector('#say').textContent + document.querySelector('#note').textContent, now = show.frames[at];
        const hand = [...text.matchAll(/([AB])手上(?:已經)?[是的](\\d)/g)].every(([, who, value]) => String(now[who]) === value), middle = [...text.matchAll(/中間還是(\\d)/g)].every(([, value]) => String(now.shared) === value);
        const way = at < show.cause ? !/往前/.test(text) && /往後|接下來/.test(text) : /往前/.test(text) && !/往後|接下來/.test(text); if (!hand || !middle || !way) seen.push([order.order.join(''), at, text]); } } return seen""")
    check('18種會少算的順序，每一步答錯的提示都跟畫面上的數字一致，往前往後也指對邊', not wrong, wrong)
    page.run("toStep(AT('倒帶找原因')); SETTLE(); PRESS('就是第6步'); STEP(.1);")
    check('答錯後倒帶，提示會換成那一步真正發生的事，也不會說出答案', '注定' in stale[0] and not any(text.startswith('錯在') for text in stale), stale)
    page.run("PRESS('直接看答案'); SETTLE();")
    check('不想找也可以直接看答案', page.run('return guide.step.found') and '讀得太早' in said(page), said(page))
    page.run(MAIN)
    page.run(PICK, 'BBBAAA')
    page.run(MAIN)
    few = page.run("return [...document.querySelectorAll('#orders button')].map(node => node.getAttribute('aria-label'))")
    spelled = page.run("const node = document.querySelectorAll('#orders button')[0]; return node.getAttribute('aria-label')")
    check('先只看自己排過的兩種', [text.split('。')[0] for text in few] == ['ABBABA，結果是1，你讓它少算的', 'BBBAAA，結果是2，你排出2的'] and 'A讀取，B讀取，B加1，A加1，B寫回，A寫回' in spelled, few)
    asked = said(page)
    told = []
    for text in ('2種', '10種', '18種', '直接看答案'):
        page.run("toStep(guide.index); SETTLE(); PRESS(value); STEP(.2);", text)
        told.append(said(page).split('｜')[0] if '｜' in said(page) else said(page))
    check('看答案之前先猜有幾種會得到2，猜完照他選的回答，不想猜也能直接看', '猜猜看' in asked and '只有2種' not in asked and '猜對了' in told[0] and '你猜10種' in told[1] and '你猜18種' in told[2] and '猜' not in told[3].split('。')[0] and all('只有2種會得到2' in text for text in told), (asked, told))
    grid = page.run("return [...document.querySelectorAll('#orders button')].map(node => [node.lastChild.textContent, node.classList.contains('mine'), [...node.querySelectorAll('i')].map(cell => cell.className).join('')])")
    panel = page.text('#orders')
    check('再展開20種：2種得到2、18種得到1，自己排過的有框，說明不是機率，也有為什麼是20種', len(grid) == 20 and sum(row[0] == '2' for row in grid) == 2 and [row[2] for row in grid if row[1]] == ['abbaba', 'bbbaaa'] and '不是機率' in panel and '不能說有九成' in panel and '為什麼剛好20種' in panel, (grid[:3], panel))
    bad = []
    for number in range(20):
        page.run("document.querySelectorAll('#orders button')[value].click(); SETTLE();", number)
        if page.run('return NUMBER().shared') != int(grid[number][0]) or '結果是' + grid[number][0] not in said(page) or not page.run("return document.querySelector('#orders').hidden"):
            bad.append((number, said(page)))
        page.run("PRESS('回到20種'); STEP(.1);")
    check('20種每一種都可以點，回到桌上重播，結果和表上一樣', not bad, bad)

    page.run(MAIN)
    for text, mode, why in (('只管讀取', 'load', '還沒寫回去'), ('只管寫回', 'store', '早就抄到舊的0')):
        page.run('PRESS(value); STEP(1.2);', text)
        page.run('SETTLE();')
        off = page.run("return [...document.querySelectorAll('#acts .choice')].find(node => node.textContent === value).disabled", text)
        check('鑰匙' + text + '：照使用者那個順序再跑一次，還是1，說得出漏在哪裡', page.run('return NUMBER().shared') == 1 and why in said(page) and off, said(page))
    held = page.run("""const show = rehearse('store', [1, 2, 2, 1, 2, 1]), c = table.stage.counter, out = []; Object.assign(c.state, { ops: show.ops, frames: show.frames, key: 1 }); for (const at of [3.9, 4.5, 5]) { c.state.at = at; table.stage.refresh(); const key = c.group.children.find(node => node.type === 'Group'); out.push(+key.position.x.toFixed(1)); } return out""")
    check('只管寫回的時候，鑰匙真的只在那一步到他手上，做完就還', held[1] > held[0] + 5 and abs(held[2] - held[0]) < .2, held)
    page.run("PRESS('從讀取管到寫回'); SETTLE();")

    bad = page.run("""let count = 0; const bad = []; const visit = list => { const show = rehearse('mutex', list); if (show.done) { count++; if (show.state.counter !== 2 || show.lost || show.ops.length !== 6) bad.push(list); return; }
      for (const id of [1, 2]) if (canStepSync(show.state, id)) visit(list.concat(id)); }; visit([]); return [count, bad.length]""")
    check('三步都管的時候，所有能點的順序（' + str(bad[0]) + '種）結果都是2', bad[0] > 2 and bad[1] == 0, bad)
    page.run("guide.step.touch('A'); STEP(2); guide.step.touch('B'); STEP(.2);")
    stopped = (page.run(PLATES), page.run("return [...document.querySelectorAll('#acts button')].map(node => node.textContent + node.disabled)"), page.run('return NUMBER()'))
    check('沒有鑰匙就進不去：B只能等，數字也沒有被動到', 'B在等鑰匙' in stopped[0] and stopped[1] == ['A：加1false', 'B在等鑰匙true'] and stopped[2]['B'] is None and stopped[2]['key'] == 'A', stopped)
    page.run(PICK, 'AABBB')
    check('做完是2，鑰匙放回來，也說了你在中間點B發生什麼事', page.run('return NUMBER().shared === 2 && NUMBER().key === null') and '這次是2' in said(page) and '你中間點了B' in said(page), said(page))
    page.run(MAIN)
    check('有鎖和沒有鎖放在一起比，說的是「兩邊都先拿同一把鎖」，代價是要等', '同一把鎖' in said(page) and '代價是' in said(page) and page.run("return table.stage.counter.state.duel === 1 && ['sum0', 'sum1'].every(name => table.stage.counter.tiles[name].visible)"), said(page))
    check('介紹名詞之前，沒有出現執行緒、Race Condition、Mutex、暫存器', page.run('return window.WORDS') == '', page.run('return window.WORDS'))
    page.run(MAIN)
    check('最後才說競爭情況（Race Condition），也說剛好得到2不代表沒問題', '競爭情況（Race Condition）' in said(page) and '執行緒' in said(page) and '剛好得到2，問題還是在' in said(page), said(page))
    page.run(MAIN)
    check('最後說程序同步、Mutex、臨界區間，也說了鎖用錯還是會出錯', all(word in said(page) for word in ('程序同步', 'Mutex', '臨界區間（Critical Section）', '少鎖一步還是可能算錯', '其中一種做法', '該等的等')), said(page))
    check('第2站最後可以直接接第3站', '第3站' in page.run("return document.querySelector('#acts .main').textContent"))
    page.run("goHome(); STEP(.8);")
    check('回首頁後，橘線會標在還沒看的那一站', page.run("const first = document.querySelector('#start').dataset.to; app.done.intro = true; openStation('sync'); STEP(1); goHome(); return [app.mode, first, document.querySelector('#stations .here').dataset.station]") == ['home', 'intro', 'cpu'])
    tap(page, 'sync', 240)
    check('第2站：沒有程式錯誤', page.errors == [], page.errors)
    page.close()


HANDS = "const { state } = table.stage.locks, now = state.frames[Math.min(Math.floor(state.at + 1e-6), state.frames.length - 1)]; return { keys: now.keys, photo: now.photo, pull: [state.pull.A, state.pull.B].map(Math.round), spare: Math.round(state.spare) };"


def test_lock(browser):
    page = Page(browser, 1280, 720)
    page.run(CLOCK)
    page.run("""window.WORDS = ''; new MutationObserver(() => { const text = document.querySelector('#guide').innerText + document.querySelector('#pins').innerText; if (!window.WORDS && /死結|Deadlock|Mutual|Hold and|Preemption|Circular|預防|避免|偵測|執行緒/.test(text)) window.WORDS = guide.step.name; }).observe(document.querySelector('#guide'), { childList: true, subtree: true, characterData: true });""")
    page.run("openStation('sync'); toStep(guide.steps.length - 1, true); SETTLE();")
    check('第2站最後可以接到兩把鑰匙，橘色按鈕還是第3站', page.run("return [...document.querySelectorAll('#acts button')].map(node => node.className + node.textContent)") == ['quiet從頭再玩', 'choice如果有兩把鑰匙呢？', 'main第3站：記憶體滿了怎麼辦？'], page.text('#acts'))
    page.run("window.WORDS = ''; PRESS('如果有兩把鑰匙呢？'); SETTLE();")
    check('先說為什麼要鎖兩本，再問他要拿到幾把', '兩本都要鎖著' in said(page) and '幾把鑰匙才能搬' in said(page), said(page))
    page.run("PRESS('看A搬一次'); STEP(2.7);")
    first = page.run(HANDS)
    page.run('SETTLE();')
    last = page.run(HANDS)
    check('看A搬一次：先拿左邊、再拿右邊、搬完兩把都還', first['keys'][:2] == ['A', None] and last['keys'] == [None] * 4 and last['photo'] == {'A': 1, 'B': 1} and '搬完就還' in said(page), (first, last))
    orders = page.run("""const out = []; const visit = list => { const show = rehearseLocks('own', list); if (show.done || show.stuck) { out.push([list, show.stuck, show.done ? show.beats.find(beat => beat.event.operation === 'WORK').who : null]); return; } for (const id of [1, 2]) if (canStepLocks(show.state, id)) visit(list.concat(id)); }; visit([]); return out""")
    wrong = []
    for order, stuck, winner in orders:
        page.run("GO('兩把鑰匙'); toStep(AT('讓他們卡住')); SETTLE();")
        page.run("for (const who of value) { guide.step.touch(who); STEP(.9); } SETTLE(); STEP(1);", ''.join('AB'[number - 1] for number in order))
        now, words = page.run(HANDS), said(page)
        good = ('兩個人都動不了了' in words and sorted(now['keys'][:2]) == ['A', 'B'] and now['pull'] == [1, 1] and now['photo'] == {'A': 0, 'B': 1}) if stuck else ('沒有卡住' in words and winner + '先把兩把都拿齊了' in words and now['keys'][:2] == [None, None] and now['pull'] == [0, 0] and now['photo'] == {'A': 1, 'B': 0})
        if not good:
            wrong.append((order, stuck, now, words))
    check('8種走法每一種都試過：4種會卡住、兩個箭頭互相指，4種搬得完、說得出為什麼', len(orders) == 8 and sum(row[1] for row in orders) == 4 and not wrong, wrong)

    page.run("GO('兩把鑰匙'); toStep(AT('讓他們卡住')); SETTLE(); guide.step.touch('B'); STEP(1.5); guide.step.touch('A'); STEP(1.5); guide.step.touch('B'); STEP(.3);")
    waits = (page.run(PLATES), page.run("return [...document.querySelectorAll('#acts button')].map(node => node.textContent + node.disabled)"))
    check('拿不到就在他旁邊寫在等哪一把，按鈕停用', 'B在等左邊的' in waits[0] and waits[1] == ['A：拿右邊false', 'B在等左邊的true'], waits)
    page.run("guide.step.touch('A'); STEP(3); SETTLE();")
    mine = page.run("return rehearseLocks('own', [2, 1, 2, 1]).ops.map(op => op.who).join('')")
    page.run(MAIN)
    before = page.run(HANDS)
    page.run("PRESS('會，總有人先放手'); STEP(.5);")
    clock = [page.run("return [...document.querySelectorAll('.plate.on')].map(node => node.textContent).filter(text => text.startsWith('過了')).join()")]
    page.run('SETTLE();')
    clock.append(page.run("return [...document.querySelectorAll('.plate.on')].map(node => node.textContent).filter(text => text.startsWith('過了')).join()"))
    check('再等1小時，鑰匙一動也沒動，也說沒有人做錯', page.run(HANDS) == before and clock[1] == '過了1小時' and clock[0] != clock[1] and '跟你猜的不一樣' in said(page) and '沒有人做錯' in said(page), (clock, said(page)))
    page.run(MAIN)
    check('四個辦法用的是使用者自己卡住的順序', page.run("return table.stage.locks.state.ops.map(op => op.who).join('')") == mine == 'BA', mine)
    wrong = []
    for order in ([1, 2, 1, 2], [1, 2, 2, 1], [2, 1, 1, 2], [2, 1, 2, 1]):
        page.run("GO('兩把鑰匙'); toStep(AT('讓他們卡住')); SETTLE(); for (const id of value) { guide.step.touch('AB'[id - 1]); STEP(1); } SETTLE(); STEP(1); toStep(AT('四個辦法')); SETTLE();", order)
        for text, why in (('多打一把鑰匙', '兩個人同時在動同一本'), ('兩把一次拿齊', '拿不齊的人空手等'), ('拿不到就先放回去', '他自己先放手'), ('大家都先拿左邊的', '也不用放回去重來')):
            page.run("window.SEEN = []; PRESS(value); for (let i = 0; i < 400 && guide.busy; i++) { STEP(.1); for (const node of document.querySelectorAll('.plate.on')) if (!SEEN.includes(node.textContent)) SEEN.push(node.textContent); } SETTLE();", text)
            now, seen = page.run(HANDS), page.run('return SEEN')
            if why not in said(page) or now['keys'] != [None] * 4 or now['photo'] != {'A': 1, 'B': 0} or now['pull'] != [0, 0] or any('undefined' in item or 'null' in item for item in seen) or ('放回去' in ''.join(seen)) != (text == '拿不到就先放回去') or now['spare'] != (text == '多打一把鑰匙'):
                wrong.append((order, text, now, seen))
    check('四種卡住的順序，換上四個辦法都搬得完，代價也各自說清楚', not wrong, wrong)
    page.run("toStep(AT('再卡一次看看')); SETTLE(); document.querySelector('#prev').click(); SETTLE();")
    check('往下走再退回來，試過的辦法還記得', page.run("return [...document.querySelectorAll('#acts .choice:disabled')].length") == 4)
    check('四個都試過之後，橘色按鈕才是唯一能按的', page.run("return [...document.querySelectorAll('#acts button:not([disabled])')].map(node => node.textContent)") == ['一直互相讓呢？', '換我試試看'])
    page.run("PRESS('一直互相讓呢？'); SETTLE();")
    live = (said(page), page.run(PLATES), page.run(HANDS))
    check('選看的一段：兩個人一直互相讓，讓了4次還是0張，才說這叫活鎖（Livelock），也說怎麼避免', '一直在動，可是誰都沒搬完' in live[0] and '活鎖（Livelock）' in live[0] and '各等不一樣久' in live[0] and '讓了4次' in live[1] and live[2]['photo'] == {'A': 0, 'B': 1}, live)
    page.run("PRESS('換我試試看'); SETTLE(); document.querySelector('#prev').click(); SETTLE();")
    orders = page.run("""const out = []; const visit = list => { const show = rehearseLocks('same', list); if (show.done || show.stuck) { out.push([list, show.stuck]); return; } for (const id of [1, 2]) if (canStepLocks(show.state, id)) visit(list.concat(id)); }; visit([]); return out""")
    wrong = []
    for order, stuck in orders:
        page.run("toStep(AT('再卡一次看看')); SETTLE(); for (const id of value) { guide.step.touch('AB'[id - 1]); STEP(.9); } SETTLE(); STEP(1);", order)
        if stuck or '怎麼點都不會卡住' not in said(page) or page.run(HANDS)['photo'] != {'A': 1, 'B': 0}:
            wrong.append((order, said(page)))
    check('大家都先拿左邊：6種走法都試過，沒有一種會卡住，數字也說對', len(orders) == 6 and not wrong and '本來有8種走法，4種會卡住。現在有6種，一種都不會' in said(page), (wrong, said(page)))
    check('介紹名詞之前，沒有出現死結、四個條件的英文、預防、避免、偵測', page.run('return window.WORDS') == '', page.run('return window.WORDS'))
    page.run(MAIN)
    four = page.run("return [...document.querySelectorAll('#causes button')].map(node => node.querySelector('small').textContent)")
    check('卡住的樣子回來了，才說死結和四個條件', '死結（Deadlock）' in said(page) and four == ['互斥 Mutual Exclusion', '占用與等候 Hold and Wait', '不可搶先 No Preemption', '循環式等候 Circular Wait'] and page.run(HANDS)['pull'] == [1, 1], (said(page), four))
    wrong = []
    for index, why in enumerate(('兩個人同時在動同一本', '「拿不到就先放回去」也是同一個道理', '為什麼不能直接把鎖搶過來', '也不用放回去重來')):
        page.run("document.querySelectorAll('#causes button')[value].click(); STEP(.2);", index)
        hidden = page.run("return document.querySelector('#causes').hidden")
        page.run('SETTLE();')
        words = said(page)
        page.run("PRESS('回到四件事'); SETTLE(); STEP(1);")
        now = page.run(HANDS)
        if not hidden or why not in words or now['pull'] != [1, 1] or now['spare'] or page.run("return document.querySelector('#causes').hidden"):
            wrong.append((index, hidden, words, now))
    check('四個條件都可以點，會演怎麼拿掉它，再回到卡住的樣子', not wrong, wrong)
    page.run(MAIN)
    check('最後分清楚預防、避免、偵測和復原、不管它，可以自己試，也可以接第3站', all(word in said(page) for word in ('預防', '避免', '偵測和復原', '退回起點', '乾脆不管')) and '第3站' in page.run("return document.querySelector('#acts .main').textContent"), said(page))
    page.run("PRESS('自己試這幾種'); STEP(.2);")
    check('自己試會到死結的自由實驗，再按看教學會回到這一站', page.run("return [app.mode, app.station].join()") == 'lab,lock' and page.run("document.querySelector('#to-lab').click(); SETTLE(); return [app.mode, app.station, guide.step.name].join()") == 'guide,lock,預防、避免、偵測')
    tap(page, 'lock', 240)
    check('第2站延伸：沒有程式錯誤', page.errors == [], page.errors)
    page.close()


CUES = " const seen = []; for (let i = 0; i < 400 && guide.busy; i++) { STEP(.05); const plate = document.querySelector('.plate.cue.on'); if (plate && seen.at(-1) !== plate.textContent) seen.push(plate.textContent); } SETTLE(); return seen;"


ENDED = "return guide.index === guide.steps.length - 1 && ![...document.querySelectorAll('#acts .main')].some(node => node.textContent === '這跟作業系統有什麼關係？')"
PLAY = """if (guide.sortable) reorder(['P2', 'P1', 'P3']); if (guide.unset) setFlag(20); const step = guide.step, set = table.state.set;
      window.LONG = window.LONG || []; const look = () => { if (guide.busy && guide.step.name !== 'CPU') { const say = document.querySelector('#say').textContent, note = document.querySelector('#note').textContent; if ((note || say.length > 20) && !LONG.some(item => item[1] === say)) LONG.push([guide.step.name, say, note]); } };
      const run = () => { for (let i = 0; i < 900 && guide.busy; i++) { STEP(.1); look(); } SETTLE(); };
      if (step.walk) { step.walk(); run(); return; }
      if (step.open && set !== 'page') { for (const who of { '讓它少算一次': 'ABBAAB', '不用鎖得到2': 'BBBAAA', '三步都管': 'BABBAAA', '讓他們卡住': 'BABA', '再卡一次看看': 'BABBAAA' }[step.name]) { step.touch(who); STEP(.2); } run(); return; }
      if (step.open) { step.touch('slot' + (step.name === '搬走誰' ? 0 : value % 3)); run(); return; }
      if (step.move && !step.found) { step.move(step.show.cause); step.judge(); run(); return; }
      const all = [...document.querySelectorAll('#acts button:not([disabled])')], pick = ['會提早', '影片', '2秒', '10種', '只管寫回', '從讀取管到', '不會，會', '多打一把', '兩把一次', '拿不到就', '大家都先', '先存回', 'SSD', '最早進來', '比較少', '開始', '看最少的搬法', '更好的排法', '多給一格', '電腦自己怎麼選', '在等下一段'].map(word => all.find(node => node.textContent.includes(word) && !node.textContent.includes('站'))).find(Boolean) || document.querySelector('#acts .main') || ['播放器', '還是一份', '關掉205', '還算', '不一定', '還能繼續播', '直接看答案'].map(word => all.find(node => node.textContent.includes(word))).find(Boolean);
      if (pick) pick.click(); run();"""


REPLAYS = {
    'intro': ['搬到記憶體', '交給CPU'],
    'open': ['打開播放器', '再打開一次', '關掉一個', '輪流用CPU', '打開看裡面'],
    'cpu': ['先選一個', '一顆1秒', '先來先做', '平均', '比比看', '可能一直輪不到', '輪流做'],
    'sync': ['少了一張', '加1有三步', '讓它少算一次', '不用鎖得到2', '鑰匙要管哪幾步', '三步都管'],
    'lock': ['兩把鑰匙', '讓他們卡住', '一直等', '四個辦法', '再卡一次看看'],
    'page': ['放不下', '用到才拿', '搬走誰', '兩種規則', '只改最後一個', '先看到後面', '多給一格', '畫一筆'],
    'stream': ['又轉圈圈', '在等下一段', '換你來等', '不等會怎樣', '按下去就播', '什麼時候播', '差在哪裡', '等待去哪了', '牌子', '牌拿光了', '換播放在等', '一次斷5秒', '位子再多', '網路很慢', '位子沒用', '先存夠', '回到影片']
}


def test_watch(browser):
    MINE = "return JSON.stringify([guide.step.name, table.state.order, guide.flag, guide.step.guess, guide.step.tried, guide.step.picked, table.state.set === 'sync' ? table.stage.counter.state.ops.map(op => op.op + op.who) : 0, table.state.set === 'lock' ? table.stage.locks.state.ops.length : 0])"
    wrong, froze, count, steps = [], [], 0, {}
    page = Page(browser, 1280, 720)
    page.run(CLOCK)
    for station in ('intro', 'open', 'cpu', 'sync', 'lock', 'page', 'stream'):
        page.run('openStation(value); SETTLE();', station)
        tested, steps[station] = set(), []
        for turn in range(110):
            here = page.run("return [guide.step.name, Boolean(guide.replay), !document.querySelector('#again').hidden && document.querySelector('#again').textContent]")
            key = (here[0], page.text('#say'))
            if here[1] and key not in tested:
                tested.add(key)
                count += 1
                if here[0] not in steps[station]:
                    steps[station].append(here[0])
                before = page.run(LOOK), page.run(MINE)
                stop = page.run("""const old = document.querySelector('#say').textContent; document.querySelector('#again').click(); const seen = [document.querySelector('#again').textContent, document.querySelector('#say').textContent !== old && !document.querySelector('#note').textContent && !document.querySelector('#acts button')]; STEP(.9); document.querySelector('#again').click(); seen.push(document.querySelector('#again').textContent);
                  const now = () => JSON.stringify([guide.tweens.map(item => item.t), guide.reel && gear().at, table.state.time, app.scene.view.x]); const still = now(); STEP(1.5); seen.push(still === now(), guide.busy); document.querySelector('#again').click(); seen.push(document.querySelector('#again').textContent); SETTLE(); return seen""")
                if stop != ['暫停', True, '繼續', True, True, '暫停']:
                    froze.append((station, here[0], stop))
                after = page.run(LOOK), page.run(MINE)
                if after != before:
                    wrong.append((station, here[0], differ(before[0], after[0]), before[1] == after[1]))
            if page.run(ENDED):
                break
            page.run('toStep(guide.index + 1); SETTLE();' if here[0] == 'CPU排程' else PLAY, turn)
        if turn > 105:
            wrong.append((station, '走不到最後', here))
    long = page.run('return LONG')
    check('動畫在跑的時候，下面最多只有一句20個字以內的提示，沒有別的說明（第1站自己動手做的「CPU」那一步除外，那時候說明是要看著做的）', not long, long)
    missed = {station: [name for name in REPLAYS[station] if name not in steps[station]] for station in REPLAYS}
    check('每一站該有重播的步驟都試過重播，沒有漏掉的', not any(missed.values()), missed)
    check('沒有列在清單上的重播步驟（新加的步驟要補進REPLAYS）', steps == REPLAYS, {station: [name for name in steps[station] if name not in REPLAYS[station]] for station in steps})
    check('重播完，畫面、說明、按鈕和使用者的答案都和重播前一樣（' + str(count) + '段）', not wrong, wrong)
    check('按下重播的那一刻，上一輪的說明和按鈕就清掉；重播中可以暫停，停住真的不動，再按才繼續', not froze, froze)
    check('看動畫和重播：沒有程式錯誤', page.errors == [], page.errors)
    page.close()


def test_stale(browser):
    page = Page(browser, 1280, 720)
    page.run(CLOCK)
    KEPT = "return [Boolean(guide.replay), document.querySelector('#again').hidden]"
    wrong = []
    for station, step, first, then in (('cpu', '輪流做', "PRESS('2秒')", '換一個秒數'), ('sync', '讓它少算一次', "for (const who of 'ABABAB') { guide.step.touch(who); STEP(.3); }", '再排一次'), ('lock', '讓他們卡住', "for (const who of 'ABAB') { guide.step.touch(who); STEP(.9); }", '再排一次'), ('page', '搬走誰', "guide.step.touch('slot0')", '再選一次'), ('page', '先看到後面', "PRESS('開始'); SETTLE(); for (let i = 0; i < 12 && guide.step.open; i++) { guide.step.touch('slot0'); SETTLE(); } PRESS('看最少的搬法')", '再試一次'), ('page', '畫一筆', "PRESS('畫一筆'); SETTLE(); PRESS('直接丟掉')", '換另一種試試')):
        page.run('openStation(value[0]); SETTLE(); toStep(AT(value[1])); SETTLE(); ' + first + '; SETTLE();', [station, step])
        before = page.run(KEPT)
        page.run('PRESS(value); SETTLE();', then)
        after = page.run(KEPT)
        if before != [True, False] or after != [False, True]:
            wrong.append((step, before, after))
    page.run("openStation('page'); SETTLE(); toStep(AT('多給一格')); SETTLE(); PRESS('比較少'); SETTLE(); PRESS('換成最久沒用的試試'); SETTLE();")
    old = said(page)
    page.run("document.querySelector('#again').click(); SETTLE();")
    if said(page) != old or '最久沒用' not in old:
        wrong.append(('多給一格', old, said(page)))
    for station, step in (('intro', '搬到記憶體'), ('intro', '交給CPU'), ('cpu', '先來先做'), ('cpu', '平均'), ('sync', '加1有三步'), ('lock', '兩把鑰匙'), ('page', '用到才拿'), ('page', '兩種規則'), ('page', '多給一格')):
        page.run('openStation(value[0]); SETTLE(); toStep(AT(value[1]), true); SETTLE();', [station, step])
        old = said(page)
        ready = page.run(KEPT)
        page.run("if (guide.replay) { document.querySelector('#again').click(); SETTLE(); }")
        if ready != [True, False] or said(page) != old:
            wrong.append((step, '退回來', ready, old, said(page)))
    check('再選一次、換一種試的時候沒有留著舊的重播；退回來看的步驟也能重播，說明一樣', not wrong, wrong)
    check('重播換來換去：沒有程式錯誤', page.errors == [], page.errors)
    page.close()


def test_cues(browser):
    MEASURE = """window.OUT = window.OUT || []; window.TIMES = window.TIMES || 0; window.CUED = window.CUED || {}; const measure = () => {
      TIMES++; (window.VISITED = window.VISITED || new Set()).add(guide.step.name); const low = document.querySelector('#guide').getBoundingClientRect().top, high = document.querySelector('header').getBoundingClientRect().bottom, calm = !guide.busy && !guide.tweens.length && !guide.reel;
      const note = (text, why) => { if (!OUT.some(row => row[1] === text && row[2] === why)) OUT.push([guide.step.name, text, why]); };
      const things = app.scene.stage.vital(app.scene.project), shown = [];
      const card = document.querySelector('#guide').getBoundingClientRect(); for (const button of document.querySelectorAll('#acts button')) { const box = button.getBoundingClientRect(); if (box.right > card.right - 6 || box.left < card.left || box.bottom > card.bottom) note(button.textContent, '蓋住說明卡的邊，按鈕跑出去'); }
      for (const item of guide.labels) { const node = item.node, text = node.textContent; if (!node.classList.contains('on')) continue; if ((node.classList.contains('key') || (node.classList.contains('tip') && (narrow() || short()))) && document.activeElement !== node) continue; const hidden = node.classList.contains('aside');
        if (node.classList.contains('cue')) { const time = CUED[guide.step.name + text] = CUED[guide.step.name + text] || [guide.step.name, text, 0]; if (!hidden) time[2]++; }
        if (hidden) { if (calm) note(text, '停下來了還藏著'); continue; }
        const box = node.getBoundingClientRect(), at = app.scene.anchor(typeof item.at === 'function' ? item.at() : item.at);
        if (box.left < -1 || box.right > innerWidth + 1 || box.top < high - 4 || box.bottom > low + 1) note(text, '跑出去');
        if (Math.max(box.left - at.x, at.x - box.right, box.top - at.y, at.y - box.bottom) > 70) note(text, '離教具太遠');
        for (const b of things) { const wide = Math.min(box.right, b.right) - Math.max(box.left, b.left), tall = Math.min(box.bottom, b.bottom) - Math.max(box.top, b.top); if (wide > 0 && tall > 0 && wide * tall > .06 * (b.right - b.left) * (b.bottom - b.top)) note(text, '蓋住數字或圖片'); }
        for (const b of shown) if (Math.min(box.right, b.right) - Math.max(box.left, b.left) > 2 && Math.min(box.bottom, b.bottom) - Math.max(box.top, b.top) > 2) note(text, '蓋住別的名牌');
        shown.push(box); } };"""
    WALK = PLAY.replace('const look = () => {', MEASURE + 'const look = () => { measure();', 1).replace('STEP(.2); } run(); return; }', 'for (let n = 0; n < 14; n++) { STEP(.1); measure(); } } run(); return; }', 1)
    out, times, brief, missed, tight = [], 0, [], [], ((640, 360),)
    for width, height in ((375, 667), (390, 844), (360, 640), (320, 568), (844, 390), (667, 375), (740, 360), (640, 360), (750, 342), (853, 480), (911, 512), (768, 1024), (1024, 576), (1280, 720), (1920, 1080)):
        page = Page(browser, width, height)
        page.run(CLOCK)
        for station in ('intro', 'open', 'cpu', 'sync', 'lock', 'page', 'stream'):
            page.run('openStation(value); SETTLE();', station)
            page.run('window.VISITED = new Set();')
            todo = page.run("return guide.steps.map(step => step.name)")
            for turn in range(110):
                here = page.run(MEASURE + 'measure(); return guide.step.name')
                if page.run(ENDED):
                    break
                page.run('toStep(guide.index + 1); SETTLE();' if here == 'CPU排程' else WALK, turn)
            seen = page.run('return [...VISITED]')
            missed += [(width, height, PLACE[station], name) for name in todo if name not in seen and not page.run('const step = guide.steps[AT(value)]; return Boolean(step.skip && step.skip())', name)]
            out += [(width, height, station, *row) for row in page.run('const list = OUT; window.OUT = []; return list')]
            brief += [(width, height, station, *row) for row in page.run('const list = Object.values(CUED).filter(row => row[2] < 3); window.CUED = {}; return list')]
        times += page.run('return TIMES')
        page.close()
    over = [row for row in out if row[5].startswith('蓋住')]
    rest = [row for row in out if not row[5].startswith('蓋住')]
    roomy = lambda rows: [row for row in rows if row[:2] not in tight]
    check('15種畫面大小，動畫途中停在任何一刻（量了' + str(times) + '次），名牌都沒有蓋住數字、圖片、鑰匙或別的名牌，按鈕也沒有跑出說明卡', not over, over)
    check('14種畫面大小（含320×568、橫放的667×375、740×360、844×390），名牌都沒有跑出畫面、離教具太遠，停下來的時候也沒有還藏著的', not roomy(rest), roomy(rest))
    check('14種畫面大小，途中的短字都看得到，沒有整段都被讓開', not roomy(brief), roomy(brief))
    check('15種畫面大小，每一站的每一步都量到了', not missed, missed)
    small = [row for row in rest + brief if row[:2] in tight]
    check('640×360又窄又矮，每一站的每一步，名牌也都看得到，沒有收起來', not small, small)
    check('名牌：沒有程式錯誤', page.errors == [], page.errors)


def test_reason(browser):
    page = Page(browser, 1280, 720)
    page.run(CLOCK)
    wrong, told = [], {}
    for order in ORDERS:
        page.run("openStation('cpu'); SETTLE(); toStep(AT('換你排')); SETTLE(); reorder(value); SETTLE();", list(order))
        page.run(MAIN)
        words = said(page)
        told[order] = words
        old, now = page.run("""const waits = order => Object.fromEntries(simulateManual(CPU_JOBS, order).rows.map(row => [row.id, row.waiting])); return [waits(['P1', 'P2', 'P3']), waits(value)]""", list(order))
        for name, key in (('圖片', 'P2'), ('解壓縮', 'P3')):
            for one, two, way, gap in re.findall(name + r'(?:還在影片後面，)?從(\d+)秒變成(\d+)秒，(多|少)等了(\d+)秒', words):
                if [int(one), int(two)] != [old[key], now[key]] or int(gap) != abs(old[key] - now[key]) or (way == '多') != (now[key] > old[key]):
                    wrong.append((order, name, words))
            if name + '移到影片前面，它不用等了' in words and now[key] != 0:
                wrong.append((order, name, words))
            for wait in re.findall(name + r'(?:還在影片後面，)?還是等(\d+)秒', words):
                if int(wait) != old[key] or old[key] != now[key]:
                    wrong.append((order, name, words))
    check('六種排法的說明都跟算出來的秒數一樣', not wrong, wrong)
    check('解壓縮、影片、圖片：說清楚圖片從24秒變成27秒，多等了3秒', '圖片還在影片後面，從24秒變成27秒，多等了3秒' in told[('P3', 'P1', 'P2')] and '解壓縮還在影片後面，還是等27秒' in told[('P2', 'P1', 'P3')] and '圖片從24秒變成27秒，多等了3秒' in told[('P1', 'P3', 'P2')], told)
    check('第1站的說明：沒有程式錯誤', page.errors == [], page.errors)
    page.close()


def test_measure(browser):
    page = Page(browser, 1280, 720)
    page.run(CLOCK)
    LAPS = """const queue = [], visit = []; window.requestAnimationFrame = act => { if (act !== loop) queue.push(act); return 0; };
      window.RESULT = null; let turns = 0, here = null;
      measure(performance.now() - 5, 2);
      while (!window.RESULT && turns++ < 60000) {
        STEP(guide.busy || app.scene.moving ? .2 : .03);
        for (const act of queue.splice(0)) act(FAKE);
        if (app.mode === 'guide' && guide.steps !== here) {
          here = guide.steps;
          visit.push(app.station);
          const step = value && here.find(item => item.name === '不用鎖得到2');
          if (step) { const press = step.touch; let count = 0; step.touch = () => press.call(step, 'ABABAB'[count++ % 6]); }
        }
      }
      return [RESULT, visit, turns];"""
    result, visit, turns = page.run(LAPS, False)
    stations = ['intro', 'open', 'cpu', 'sync', 'lock', 'page', 'stream']
    check('效能測試連續玩兩輪都玩得完，每一輪七段都走過', bool(result) and visit == stations * 2 and '第2輪' in result and '卡在' not in result, (result, visit, turns))
    page.run("document.querySelectorAll('body > pre').forEach(node => node.remove()); goHome(); STEP(1)")
    stuck = page.run(LAPS, True)
    check('自動操作真的過不去的時候會停下來，說出第幾輪、哪一步、按過的順序', bool(stuck[0]) and stuck[0].startswith('第1輪卡在「不用鎖得到2」') and '按過的順序：A A A B B B' in stuck[0], stuck)
    check('效能測試：沒有程式錯誤', page.errors == [], page.errors)
    page.close()


def test_edges(browser):
    page = Page(browser, 1280, 720, '?lab=cpu')
    page.run("window.NAMED = name => [...document.querySelectorAll('.transport button')].find(b => b.offsetParent && b.textContent === name)")
    KEYS = "return ['上一步', '下一步'].map(name => NAMED(name).disabled)"
    start = page.run(KEYS)
    page.run("NAMED('下一步').click()")
    middle = page.run(KEYS)
    for _ in range(40):
        if page.run(KEYS)[1]:
            break
        page.run("NAMED('下一步').click()")
        page.page.wait_for_timeout(500)
    end = page.run(KEYS)
    check('第1站自由實驗：還沒開始不能按上一步，跑完不能按下一步', start == [True, False] and middle == [False, False] and end == [False, True], [start, middle, end])
    page.close()
    page = Page(browser, 1280, 720, '?lab=cpu&jobs=0-24,0-3,0-3&algo=FCFS&vs=SJF')
    FLAGS = "return [...document.querySelectorAll('.drawing .flag')].map(node => node.getAttribute('visibility'))"
    hidden = page.run(FLAGS)
    page.run(AT, 5)
    seen = page.run(FLAGS)
    check('第1站自由實驗：兩種排法從哪裡開始不一樣，也是播到了才標', hidden == ['hidden', 'hidden'] and seen == ['visible', 'visible'], [hidden, seen])
    page.close()
    page = Page(browser, 1280, 720, '?lab=page&ref=1-2-1-3-4-1&frames=3&algo=FIFO&vs=LRU')
    page.run("window.NAMED = name => [...document.querySelectorAll('.transport button')].find(b => b.offsetParent && b.textContent === name)")
    MARKS = "return document.querySelectorAll('.frames .fork').length"
    before = page.run(MARKS)
    for _ in range(40):
        if page.run("return NAMED('下一步').disabled"):
            break
        page.run("NAMED('下一步').click()")
    check('第3站自由實驗：開始之前不會先標出兩種規則從哪裡不一樣，看到那一步才標', before == 0 and page.run(MARKS) == 2, [before, page.run(MARKS)])
    page.close()


def test_return(browser):
    WHERE = "return [app.mode, app.station, app.mode === 'guide' ? guide.step.name : '', app.station === 'cpu' && app.mode === 'guide' ? [...document.querySelectorAll('.row-tag.on')].map(node => node.textContent).join('｜').includes('就是你排的') : '']"
    for width, height in ((1280, 720), (375, 667)):
        page = Page(browser, width, height)
        page.run(CLOCK)
        real, wrong = page.page, []

        def look(name, want):
            page.run('SETTLE();')
            got = page.run(WHERE)
            if got[:len(want)] != want:
                wrong.append((name, want, got))

        def jump(number):
            if real.locator('#steps').is_visible():
                real.click('#steps [data-chapter="%s"]' % number)
                return
            real.click('#chapters')
            real.click('#map [data-chapter="%s"]' % number)

        def finish():
            page.run("openStation('cpu'); SETTLE(); toStep(AT('換你排')); SETTLE(); reorder(['P2', 'P3', 'P1']); SETTLE(); toStep(AT('CPU排程'), true); SETTLE();")
        end = ['guide', 'cpu', 'CPU排程', True]
        finish()
        real.click('#acts .main')
        look('第1站最後按到第2站', ['guide', 'sync', '少了一張'])
        if page.run("return document.querySelector('#prev').getAttribute('aria-label')") != '回到第1站':
            wrong.append('箭頭沒有說會回到第1站')
        real.click('#prev')
        look('按箭頭回到第1站最後', end)
        if not real.locator('#acts button', has_text='延伸').is_visible():
            wrong.append('回來之後看不到延伸')
        real.click('#acts .main')
        look('再到第2站', ['guide', 'sync'])
        real.go_back()
        look('按瀏覽器的上一頁', end)
        real.click('#acts .main')
        page.run('SETTLE();')
        jump('1+')
        look('從第2站點上面的1+', ['guide', 'cpu', '可能一直輪不到'])
        if page.run("return [...document.querySelectorAll('#steps [aria-current=true], #map [aria-current=true]')].map(node => node.querySelector('i').textContent).join()") != '1+,1+':
            wrong.append('上面沒有標出1+')
        finish()
        real.locator('#acts button', has_text='自己改題目玩').click()
        look('自己改題目玩', ['lab', 'cpu'])
        if page.text('#to-lab') != '回到第1站' or page.run("return document.querySelector('#to-lab').getBoundingClientRect().left > innerWidth * .4"):
            wrong.append(('自由實驗左上角沒有寫回到第1站', page.text('#to-lab')))
        real.click('#labs [data-lab=page]')
        look('又換到別的實驗', ['lab', 'page'])
        real.click('#to-lab')
        look('還是回得到第1站', end)
        page.run("openStation('sync'); SETTLE(); toStep(AT('讓它少算一次')); SETTLE(); for (const who of 'AB') { guide.step.touch(who); STEP(2); }")
        jump('3')
        look('第2站玩到一半跳去第3站', ['guide', 'page', '放不下'])
        jump('2')
        look('點回第2站要接著原本那一步', ['guide', 'sync', '讓它少算一次'])
        real.click('#brand')
        look('左上角回首頁', ['home'])
        real.go_back()
        look('從首頁按上一頁', ['guide', 'sync', '讓它少算一次'])
        real.go_forward()
        look('再按下一頁', ['home'])
        page.run("openLab('sync')")
        if page.text('#to-lab') != '看教學':
            wrong.append(('從首頁進自由實驗應該寫看教學', page.text('#to-lab')))
        real.go_back()
        look('從首頁進自由實驗再按上一頁', ['home'])
        for spot in ("openStation('cpu')", "openLab('cpu')"):
            page.run(spot + '; SETTLE();')
            if page.run("return document.querySelector('header').scrollWidth > innerWidth || [...document.querySelectorAll('header button')].some(node => node.offsetParent && node.getBoundingClientRect().right > innerWidth)"):
                wrong.append((spot, '上面那一排超出畫面'))
        check('%d×%d按錯地方都回得來：箭頭、章節、1+、自由實驗、瀏覽器上一頁，自己排的順序也還在' % (width, height), not wrong, wrong)
        check('%d×%d按來按去沒有程式錯誤' % (width, height), page.errors == [], page.errors)
        page.close()


def test_halfway(browser):
    SEE = "return [guide.step.name, document.querySelector('#say').textContent, [...document.querySelectorAll('#acts button')].map(node => node.textContent + (node.disabled ? '不能按' : '')).join('｜')]"
    page = Page(browser, 1280, 720)
    page.run(CLOCK)
    wrong, asked = [], 0
    for station in ('intro', 'open', 'cpu', 'sync', 'lock', 'page', 'stream'):
        page.run('app.places = {}; openStation(value); SETTLE();', station)
        for index in range(page.run('return guide.steps.length')):
            enter = 'app.places = {}; if (value) toStep(value - 1, true); toStep(value); SETTLE();'
            page.run(enter, index)
            if page.run('return guide.ended || isLast(guide.steps, guide.index)'):
                continue
            asked += 1
            before, ways = page.run(SEE), ["document.querySelector('#to-lab').click(); STEP(.2); document.querySelector('#to-lab').click();"]
            if not page.run('return guide.step.extra'):
                ways.append('goHome(); STEP(1); openStation(value);')
            for way in ways:
                page.run(way + ' SETTLE();', station)
                if page.run(SEE) != before:
                    wrong.append((station, way[:12], before, page.run(SEE)))
                page.run(enter, index)
    check('還沒回答就離開再回來，%d個問題都停在原本的地方，不會先看到答案' % asked, asked > 15 and not wrong, (asked, wrong))
    check('問題回答到一半離開再回來：沒有程式錯誤', page.errors == [], page.errors)
    page.close()


def test_phone(browser):
    bad = []
    for width, height in ((360, 640), (375, 667), (390, 844), (430, 932)):
        page = Page(browser, width, height, '?station=cpu')
        page.run(CLOCK)
        for name in page.run('return guide.steps.map(step => step.name)'):
            if name in ('先選一個', 'CPU'):
                continue
            page.run('GO(value)', name)
            bad += page.run("""const size = innerWidth + 'x' + innerHeight, out = [], hit = (p, q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 3 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3;
              const chip = table.state.aside < .5 && table.state.chip > .5 ? app.scene.stage.vital(app.scene.project)[0] : null;
              for (const pin of document.querySelectorAll('.pin.on')) { const box = pin.getBoundingClientRect(); if (chip && hit(chip, box)) out.push([size, value, pin.textContent, '蓋住CPU']);
                if (pin.dataset.turn && getComputedStyle(pin, '::after').position !== 'static') out.push([size, value, pin.textContent, '號碼浮在名字上面']); }
              for (const tag of document.querySelectorAll('.row-tag.on')) { const box = tag.getBoundingClientRect(); if (box.left < 0 || box.right > innerWidth) out.push([size, value, tag.textContent, '跑出去']); }
              return out""", name)
        page.close()
    check('直式手機第1站：名牌沒有蓋住CPU，號碼沒有蓋住名字，比較的牌子沒有被切掉', not bad, bad)


def test_again(browser):
    small = []
    for width, height, low in ((320, 568, 40), (375, 667, 40), (390, 844, 40), (844, 390, 40), (1280, 720, 34)):
        page = Page(browser, width, height, '?station=sync')
        page.run(CLOCK)
        page.run("GO('加1有三步'); toStep(AT('加1有三步')); SETTLE(); document.querySelector('#acts .main').click(); STEP(.5);")
        for name in ('#again', '#prev', '#hurry'):
            box = page.run("const box = document.querySelector(value).getBoundingClientRect(); return [box.width, box.height, box.right <= innerWidth && box.bottom <= innerHeight]", name)
            if box[1] < low or box[0] < low or not box[2]:
                small.append((width, height, name, box))
        cover = page.run("const a = document.querySelector('#again').getBoundingClientRect(), b = document.querySelector('#hurry').getBoundingClientRect(), c = document.querySelector('#say').getBoundingClientRect(); const hit = (p, q) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom; const range = document.createRange(); range.selectNodeContents(document.querySelector('#say')); return [hit(a, b), [...range.getClientRects()].some(box => hit(a, box) || hit(b, box))]")
        if any(cover):
            small.append((width, height, '疊在一起', cover))
        page.close()
    check('暫停和重播在手機至少40像素高，沒有和跳過動畫或文字疊在一起', not small, small)


SPEED = """window.SPOTS = () => { const s = table.stage, map = new Map(); if (!s.group.visible || table.state.mat < .5) return map; const T = app.scene.debug.THREE, v = new T.Vector3(), m = new T.Matrix4();
  const add = (key, e, size) => { if (size < .3) return; const p = app.scene.project(v.set(e[12], e[13], e[14])); map.set(key, [p.x, p.y]); };
  s.group.traverseVisible(node => { if (!node.isMesh || (node.parent && node.parent.isMesh)) return; node.updateWorldMatrix(true, false); const w = node.matrixWorld, own = Math.hypot(node.scale.x, node.scale.y, node.scale.z) / 1.7320508;
    if (!node.isInstancedMesh) { add(String(node.id), w.elements, own); return; }
    for (let k = 0; k < node.count; k++) { m.fromArray(node.instanceMatrix.array, k * 16); const e = m.elements, size = Math.hypot(e[0], e[1], e[2]); if (size > 1e-4) add(node.id + '#' + k, m.premultiply(w).elements, size); } });
  return map; };
window.FAST = []; window.LIVE = new Map(); window.OLD = null; window.CARD = '';
window.PACE_ = () => { const now = app.scene.moving ? null : SPOTS(), card = document.querySelector('#guide').offsetHeight + app.station; window.TICKS = (window.TICKS || 0) + 1;
  const drop = key => { const one = LIVE.get(key); LIVE.delete(key); if (one && one.far >= 100 && one.n > 1 && one.n / 30 < value.least) FAST.push([app.station, guide.step.name, Math.round(one.far), +(one.n / 30).toFixed(2), document.querySelector('#say').textContent]); if (one && one.far >= 100) window.COUNT = (window.COUNT || 0) + 1; };
  if (!now || !OLD || card !== CARD) { LIVE.clear(); window.OLD = now; window.CARD = card; return; }
  const moved = []; for (const [key, p] of now) { const o = OLD.get(key); if (o && Math.hypot(p[0] - o[0], p[1] - o[1]) > 1.2) moved.push([key, Math.hypot(p[0] - o[0], p[1] - o[1])]); }
  const set = new Set(moved.map(item => item[0])); for (const [key, one] of [...LIVE]) if (!set.has(key) && ++one.still > 2) drop(key);
  for (const [key, far] of moved) { const one = LIVE.get(key) || { far: 0, n: 0, still: 0 }; one.far += far; one.n += 1 + one.still; one.still = 0; LIVE.set(key, one); }
  window.OLD = now; };
window.STEP = seconds => { for (let i = 0; i < Math.ceil(seconds * 30); i++) { FAKE += 100 / 3; loop(FAKE); PACE_(); } }; window.SETTLE = () => { for (let i = 0; i < 2700 && (guide.busy || guide.tweens.length || app.scene.moving); i++) { FAKE += 100 / 3; loop(FAKE); PACE_(); } for (let i = 0; i < 6; i++) { FAKE += 100 / 3; loop(FAKE); PACE_(); } };"""


def test_moves(browser):
    fast, count = [], 0
    for width, height in ((1280, 720), (390, 844)):
        for station in ('intro', 'open', 'cpu', 'sync', 'lock', 'page', 'stream'):
            page = Page(browser, width, height)
            page.run(CLOCK)
            page.run(SPEED, {'least': .16})
            page.run('openStation(value); SETTLE();', station)
            for turn in range(110):
                if page.run(ENDED):
                    break
                page.run("toStep(guide.index + 1); SETTLE();" if page.run('return guide.step.name') == 'CPU排程' else PLAY, turn)
            fast += [(width, *item) for item in page.run('return FAST')]
            count += page.run('return window.COUNT || 0')
            page.close()
    check('主線從頭走到尾，沒有一樣東西快到像直接跳過去（桌機和手機，%d次移動）' % count, not fast and count > 500, fast)
    page = Page(browser, 1280, 720)
    page.run(CLOCK + TRUTH + DESK + REACH)
    page.run("openStation('stream'); SETTLE(); BEGIN('換你來等'); guide.step.begin(); SETTLE();")
    slow = []
    for text, n in (('下載一段', 3), ('播放一段', 2)):
        got = page.run("""const card = table.stage.stream.vital[value[1] - 1], at = () => { const p = app.scene.project(card.getWorldPosition(new app.scene.debug.THREE.Vector3())); return [p.x, p.y]; };
          HIT(value[0]); let old = at(), frames = 0, far = 0; for (let i = 0; i < 90 && guide.busy; i++) { T1(); if (!card.visible) continue; const now = at(), d = Math.hypot(now[0] - old[0], now[1] - old[1]); if (d > 1) frames++; far += d; old = now; } SETTLE(); return [far, frames / 30]""", [text, n])
        slow.append((text, round(got[0]), round(got[1], 2)))
    check('第4站第2步自己按的時候，卡片飛過去至少0.33秒，眼睛跟得上', all(far > 90 and secs >= .33 for _, far, secs in slow), slow)
    page.close()


CONTROLS = """window.CONTROLS = () => { const out = [], name = node => (node.innerText || node.getAttribute('aria-label') || node.id).replace(/\\s+/g, ' ').trim();
  const seen = node => { const box = node.getBoundingClientRect(), look = getComputedStyle(node); return box.width > 2 && box.height > 2 && look.visibility === 'visible' && Number(look.opacity) > .05; };
  const list = [...document.querySelectorAll('#guide button, header button, header a')].filter(seen), boxes = list.map(node => node.getBoundingClientRect());
  list.forEach((node, i) => { const a = boxes[i], own = '「' + name(node) + '」';
    if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) out.push(own + '跑出畫面');
    if (node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflow !== 'visible') out.push(own + '字被切掉');
    for (let j = i + 1; j < list.length; j++) { const b = boxes[j], w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (w > 1 && h > 1 && !node.contains(list[j]) && !list[j].contains(node)) out.push(own + '和「' + name(list[j]) + '」疊在一起，寬' + Math.round(w) + '高' + Math.round(h)); }
    for (const [x, y] of [[.5, .5], [.18, .22], [.82, .22], [.18, .78], [.82, .78]]) { const hit = document.elementFromPoint(a.left + a.width * x, a.top + a.height * y); if (hit !== node && !node.contains(hit)) { const up = hit && hit.closest('button, a'); out.push(own + '按下去會按到「' + (up ? name(up) : hit ? hit.id || hit.tagName : '外面') + '」'); break; } } });
  for (const id of ['say', 'note']) { const range = document.createRange(); range.selectNodeContents(document.getElementById(id)); for (const t of range.getClientRects()) list.forEach((node, i) => { const b = boxes[i]; if (t.width > 1 && Math.min(t.right, b.right) - Math.max(t.left, b.left) > 2 && Math.min(t.bottom, b.bottom) - Math.max(t.top, b.top) > 3) out.push('「' + name(node) + '」壓到說明文字'); }); }
  /* 標點不能排到一行的最前面。一句太長、中間沒有標點的時候才會這樣 */
  for (const id of ['say', 'note']) { const node = document.getElementById(id).firstChild; if (!node || node.nodeType !== 3) continue; const range = document.createRange(); let last = null;
    for (let i = 0; i < node.data.length; i++) { range.setStart(node, i); range.setEnd(node, i + 1); const b = range.getClientRects()[0]; if (!b) continue; if (last !== null && b.top > last + 6 && '，。、？！：；」）'.includes(node.data[i])) out.push('「' + node.data.slice(Math.max(0, i - 8), i + 1) + '」的標點跑到下一行最前面'); last = b.top; } }
  return [...new Set(out)]; };
document.head.append(Object.assign(document.createElement('style'), { textContent: '*, *::before, *::after { transition: none !important; animation: none !important; }' }));
window.FOUND = []; window.KNOWN = new Set(); window.LOOKS = 0; window.BUSYLOOKS = 0;
window.WATCH_ = () => { if (app.mode !== 'guide' || !guide.step) return; const acts = [...document.querySelectorAll('#acts button')].map(node => node.textContent + node.disabled).join(), key = [guide.busy, guide.paused, acts, document.querySelector('#say').textContent, document.querySelector('#note').textContent, Math.round(document.querySelector('#guide').offsetHeight / 16), document.querySelector('#again').textContent].join('｜');
  if (KNOWN.has(key)) return; KNOWN.add(key); LOOKS++; if (guide.busy && document.querySelector('#acts button:not([disabled])')) BUSYLOOKS++;
  for (const text of CONTROLS()) FOUND.push([app.station, guide.step.name, guide.busy ? (guide.paused ? '暫停' : '動畫在跑') : '停著', text]); };
window.STEP = seconds => { for (let t = 0; t < seconds; t += .05) { FAKE += 50; loop(FAKE); WATCH_(); } }; window.SETTLE = () => { for (let i = 0; i < 1800 && (guide.busy || guide.tweens.length || app.scene.moving); i++) { FAKE += 50; loop(FAKE); WATCH_(); } STEP(.2); };"""
SCREENS = [(320, 568, 1), (375, 667, 1), (390, 844, 1), (667, 375, 1), (844, 390, 1), (1024, 768, 1), (1280, 720, 1), (1366, 768, 1), (1536, 864, 1), (1920, 1080, 1), (1024, 576, 1.25), (853, 480, 1.5), (1093, 614, 1.25), (911, 512, 1.5)]


def sized(width, height, zoom):
    return '%d×%d' % (width, height) if zoom == 1 else '%d×%d放大%d%%' % (round(width * zoom), round(height * zoom), zoom * 100)


def test_controls(browser):
    found, looks, busy = [], 0, 0
    for width, height, zoom in SCREENS:
        page = Page(browser, width, height, device_scale_factor=zoom)
        page.run(CLOCK + CONTROLS)
        for station in ('intro', 'open', 'cpu', 'sync', 'lock', 'page', 'stream'):
            page.run('openStation(value); SETTLE();', station)
            for turn in range(110):
                if page.run(ENDED):
                    break
                page.run("toStep(guide.index + 1); SETTLE();" if page.run('return guide.step.name') == 'CPU排程' else PLAY, turn)
                if turn % 3 == 0:
                    page.run("const again = document.querySelector('#again'); if (guide.replay && !again.hidden) { again.click(); STEP(.8); again.click(); STEP(.1); again.click(); SETTLE(); }")
        page.run("""openStation('stream'); toStep(AT('什麼時候播')); SETTLE(); if (guide.step.going) guide.step.begin(); const hit = text => { const node = [...document.querySelectorAll('#acts button')].find(item => item.textContent.includes(text)); if (node) node.click(); };
          hit('改成時間自己走'); STEP(2.4); document.querySelector('#again').click(); STEP(.2); document.querySelector('#again').click(); STEP(.6); hit('重來，一秒一秒等'); SETTLE(); hit('改成時間自己走'); STEP(1.5); hit('現在開始播'); SETTLE();""")
        page.run("""guide.busy = true; guide.paused = false; tell('這是只有測試才會出現的句子', ''); offer({ text: '現在開始播放影片', act: () => {} }, { quiet: true, text: '改成一秒一秒慢慢來', act: () => {} }); document.querySelector('#hurry').hidden = false; layout(); KNOWN.clear(); WATCH_(); guide.busy = false;""")
        found += [(sized(width, height, zoom), *item) for item in page.run('return FOUND')]
        looks += page.run('return LOOKS')
        busy += page.run('return BUSYLOOKS')
        if page.errors:
            found.append((sized(width, height, zoom), page.errors))
        page.close()
    check('按鈕沒有疊在一起、被蓋住、跑出畫面或把字切掉，標點也沒有排到行首：七站、14種畫面大小和放大，動畫在跑、暫停、重播也都看（看了%d種畫面，其中%d種是一邊跑一邊有按鈕）' % (looks, busy), not found and looks > 3000 and busy >= 14, found)
    wrong = []
    for width, height, zoom in SCREENS:
        page = Page(browser, width, height, '?station=stream&dpr=.2', device_scale_factor=zoom)
        size = sized(width, height, zoom)

        def press(text, where='#guide button'):
            spot = page.page.evaluate("""([where, text]) => { const node = [...document.querySelectorAll(where)].find(item => item.textContent.includes(text) && item.getClientRects().length); if (!node) return null; const box = node.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; }""", [where, text])
            if not spot:
                return False
            page.page.mouse.click(*spot)
            return True

        def begin():
            page.run("toStep(guide.steps.findIndex(step => step.name === '什麼時候播')); guide.step.live = false; guide.step.begin();")
            page.page.wait_for_function("() => [...document.querySelectorAll('#acts button')].some(node => node.textContent === '改成時間自己走')", timeout=60000)
            page.page.wait_for_timeout(700)
            press('改成時間自己走')
            page.page.wait_for_function('() => guide.busy && table.stage.stream.state.at > 1.1', timeout=120000)
        now = "return [guide.step.name, guide.busy, guide.paused, Boolean(guide.step.going), Boolean(guide.step.live), [...document.querySelectorAll('#acts button')].map(node => node.textContent), Math.round((guide.step.saved || 0) * 10) / 10]"
        begin()
        press('暫停')
        page.page.wait_for_timeout(300)
        got = page.run(now)
        if not got[2] or got[3]:
            wrong.append((size, '暫停', got))
        press('繼續')
        page.page.wait_for_timeout(300)
        press('重來，一秒一秒等')
        page.page.wait_for_timeout(600)
        got = page.run(now)
        still = page.run('return table.stage.stream.state.at')
        page.page.wait_for_timeout(1500)
        later = page.run(now) + [page.run('return table.stage.stream.state.at')]
        if got[1] or got[3] or got[4] or '先等1秒' not in got[5] or still or later != got + [0]:
            wrong.append((size, '重來，一秒一秒等', got, still, later))
        begin()
        press('現在開始播')
        page.page.wait_for_timeout(900)
        got = page.run(now)
        if not got[3] or not 1 <= got[6] <= 5:
            wrong.append((size, '現在開始播', got))
        press('跳過動畫')
        page.page.wait_for_timeout(500)
        skipped = page.run(now)
        press('重播')
        page.page.wait_for_timeout(500)
        again = page.run(now)
        if got[1] is not True or skipped[1] or skipped[0] != '什麼時候播' or not any('秒差在哪裡' in text for text in skipped[5]) or not again[1] or again[0] != '什麼時候播':
            wrong.append((size, '跳過動畫、重播', got, skipped, again))
        if min(width, height) < 500 and zoom == 1:
            begin()
            page.run(CONTROLS)
            for turned in ((height, width), (width, height)):
                page.page.set_viewport_size({'width': turned[0], 'height': turned[1]})
                page.page.wait_for_timeout(700)
                bad = page.run('return CONTROLS()')
                if bad or not page.run('return guide.busy'):
                    wrong.append((size, '轉成%d×%d' % turned, bad))
        if page.errors:
            wrong.append((size, page.errors))
        page.close()
    check('第4站第5步時間自己走的時候，用真的滑鼠按暫停、繼續、改成一秒一秒、現在開始播、跳過動畫、重播，做的事都跟按鈕寫的一樣，手機轉過去再轉回來也是（14種畫面大小和放大）', not wrong, wrong)
    wrong, count = [], 0
    for width, height, zoom in SCREENS:
        page = Page(browser, width, height, '?lab=cpu&dpr=.2', device_scale_factor=zoom)
        for lab in ('cpu', 'sync', 'lock', 'page', 'stream'):
            got = page.run("""openLab(value); const root = document.querySelector('.lab-page[data-page=' + value + ']'), out = []; for (const fold of root.querySelectorAll('details')) fold.open = true;
              const next = [...root.querySelectorAll('.transport button')].find(node => node.textContent === '下一步'); if (next) for (let i = 0; i < 3 && !next.disabled; i++) next.click();
              const list = [...root.querySelectorAll('button, select, input, summary')].filter(node => node.getClientRects().length && getComputedStyle(node).visibility === 'visible' && node.getBoundingClientRect().width > 6);
              const name = node => (node.innerText || node.getAttribute('aria-label') || node.tagName).replace(/\\s+/g, ' ').trim().slice(0, 20);
              for (const node of list) { node.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); const a = node.getBoundingClientRect();
                for (const [x, y] of [[.5, .5], [.2, .25], [.8, .25], [.2, .75], [.8, .75]]) { const hit = document.elementFromPoint(a.left + a.width * x, a.top + a.height * y); if (hit !== node && !node.contains(hit) && !(hit && hit.contains(node) && hit.tagName === 'LABEL')) { out.push(name(node) + '：按到' + (hit ? name(hit) + '（' + hit.tagName + '.' + hit.className + '）' : '外面')); break; } } }
              return [list.length, out];""", lab)
            count += got[0]
            if got[1]:
                wrong.append((sized(width, height, zoom), lab, got[1][:6]))
        if page.errors:
            wrong.append((sized(width, height, zoom), page.errors))
        page.close()
    check('五個自由實驗的按鈕、選單、輸入框，捲到畫面中間以後按下去都是它自己，沒有被別的東西蓋住（14種畫面大小和放大，%d個）' % count, not wrong and count > 1000, wrong)


FITS = """window.FITS = () => { const out = [], card = document.querySelector('#guide').getBoundingClientRect(), high = document.querySelector('header').getBoundingClientRect().bottom, inside = (x, y) => x >= 0 && x <= innerWidth && y >= high - 1 && y <= innerHeight;
  const name = node => (node.innerText || node.getAttribute('aria-label') || node.id).replace(/\\s+/g, ' ').trim();
  if (card.top < high - 1 || card.bottom > innerHeight + 1) out.push('說明卡跑出畫面：上面在' + Math.round(card.top) + '，高' + Math.round(card.height));
  for (const node of document.querySelectorAll('#guide button')) { const a = node.getBoundingClientRect(); if (a.width < 2 || a.height < 2) continue;
    for (const [x, y] of [[.5, .5], [.15, .2], [.85, .2], [.15, .8], [.85, .8]]) { const px = a.left + a.width * x, py = a.top + a.height * y, hit = document.elementFromPoint(px, py); if (!inside(px, py) || !(hit === node || node.contains(hit))) { out.push('「' + name(node) + '」按不到，在' + Math.round(a.left) + ',' + Math.round(a.top)); break; } } }
  for (const id of ['say', 'note']) { const node = document.getElementById(id), range = document.createRange(); range.selectNodeContents(node); const wide = node.getBoundingClientRect().width; for (const r of range.getClientRects()) { if (r.width < 2) continue; if (!inside(r.left + 1, r.top + r.height / 2) || !inside(r.right - 1, r.top + r.height / 2)) { out.push('說明文字看不到：' + node.textContent.slice(0, 12)); break; } }
    if (node.textContent.length > 20 && wide < 9 * parseFloat(getComputedStyle(node).fontSize)) out.push('說明文字被擠成一條，寬' + Math.round(wide)); }
  const plates = [...document.querySelectorAll('.plate.on')].filter(node => !node.classList.contains('tip')), seen = plates.filter(node => !node.classList.contains('aside')).map(node => node.textContent);
  return { bad: out, high: Math.round(card.height), plates: seen, lost: plates.map(node => node.textContent).filter(text => !seen.includes(text)), key: [app.station, guide.step.name, document.querySelector('#say').textContent, guide.busy, guide.paused].join('｜') }; };"""
TURNS = [((375, 667), (667, 375)), ((667, 375), (375, 667)), ((844, 390), (667, 375)), ((759, 400), (760, 400)), ((759, 600), (760, 600)), ((390, 844), (844, 390)), ((1024, 768), (768, 1024)), ((375, 553), (667, 331)), ((390, 664), (750, 342))]


def turned(page, size, wait=0):
    if page.run('return innerWidth === value[0] && innerHeight === value[1]', list(size)):
        return
    count = page.run("if (window.TURNED === undefined) { window.TURNED = 0; addEventListener('resize', () => { TURNED += 1; }); } return TURNED")
    page.page.set_viewport_size({'width': size[0], 'height': size[1]})
    told = lambda limit: page.page.wait_for_function('([w, h, count]) => innerWidth === w && innerHeight === h && TURNED > count', arg=[*size, count], polling=10, timeout=limit)
    try:
        told(10000)
    except PlaywrightTimeout:
        page.page.set_viewport_size({'width': size[0], 'height': size[1] + 1})
        page.page.wait_for_timeout(200)
        page.page.set_viewport_size({'width': size[0], 'height': size[1]})
        told(30000)
    page.page.wait_for_timeout(wait)


def test_rotate(browser):
    def tap(page, text):
        spot = page.page.evaluate("""text => { const node = [...document.querySelectorAll('#guide button')].find(item => (item.innerText + (item.getAttribute('aria-label') || '')).includes(text) && !item.disabled && item.getClientRects().length); if (!node) return null; const box = node.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; }""", text)
        if spot:
            page.page.mouse.click(*spot)
        return bool(spot)
    wrong, asked = [], []
    for index, (start, goal) in enumerate(TURNS[:5] + [((844, 390), (375, 667))]):
        for quiet in (False, True):
            page = Page(browser, *start, '?station=page&dpr=.2', reduced_motion='reduce' if quiet else 'no-preference')
            page.run(FITS)
            page.run("toStep(guide.steps.findIndex(step => step.name === '多給一格'));")
            page.page.wait_for_function("() => [...document.querySelectorAll('#acts button')].some(node => node.textContent === '比較少')", timeout=60000)
            page.page.wait_for_timeout(700)
            answer = ('比較少', '反而更多')[index % 2]
            tap(page, answer)
            page.page.wait_for_function("() => !guide.busy && [...document.querySelectorAll('#acts button')].some(node => node.textContent.includes('資料改過了'))", timeout=120000)
            page.page.wait_for_timeout(600)
            where, title = '%d×%d→%d×%d，%s，%s' % (*start, *goal, '減少動態' if quiet else '一般動畫', answer), page.text('#say')
            ways = [goal, start, goal] if index != 5 else [goal, (667, 375)]
            page.run("window.KEPT = [document.activeElement, ...document.querySelectorAll('#acts button')]; window.INDEX = guide.index;")
            for size in ways:
                turned(page, size, 900)
                got = page.run('return FITS()')
                if got['bad'] or page.text('#say') != title:
                    wrong.append((where, '現在是%d×%d' % size, got['bad'], got['high']))
                if not page.run("return document.activeElement === KEPT[0] && KEPT.every(node => node.isConnected) && guide.index === INDEX"):
                    asked.append((where, '現在是%d×%d' % size, '按鈕被重做、焦點跑掉或換了一步'))
            tap(page, '重播')
            if not quiet:
                page.page.wait_for_timeout(500)
                tap(page, '暫停')
                for size in (start, goal):
                    turned(page, size, 900)
                    got = page.run('return [FITS(), guide.busy, guide.paused]')
                    if got[0]['bad'] or got[1:] != [True, True]:
                        wrong.append((where, '暫停中轉成%d×%d' % size, got))
                tap(page, '繼續')
                tap(page, '跳過動畫')
            page.page.wait_for_timeout(900)
            back = page.text('#say')
            tap(page, '資料改過了')
            page.page.wait_for_timeout(1500)
            after = page.run('return guide.step.name')
            tap(page, '上一步')
            page.page.wait_for_timeout(1500)
            home = page.run('return [guide.step.name, FITS().bad]')
            if back != title or after != '畫一筆' or home != ['多給一格', []] or page.errors:
                asked.append((where, back, after, home, page.errors))
            page.close()
    check('第3站7/9看完結果再把手機轉過去：說明、按鈕都還在畫面裡、按得到，沒有被擠成一條（6種轉法，一般和減少動態，答對答錯，暫停中也轉）', not wrong, wrong)
    check('轉完以後重播、暫停、繼續、跳過、下一步、上一步都還能用，答案沒有不見', not asked, asked)
    def walk(size, goal):
        page = Page(browser, *size)
        page.run(CLOCK + FITS + "document.head.append(Object.assign(document.createElement('style'), { textContent: '*, *::before, *::after { transition: none !important; animation: none !important; }' }));")
        seen, bad, lost = {}, [], []

        def look(kind):
            before = page.run('return FITS().key') if goal else None
            for now in ([goal, size] if goal else [size]):
                if goal:
                    turned(page, now)
                    page.run('STEP(.1)')
                got = page.run('return FITS()')
                if goal and kind != '動畫在跑' and got['key'] != before:
                    lost.append((now, kind, before, got['key']))
                seen.setdefault((now, got['key']), (got['high'], got['plates'], got['lost'], now[1] < 350))
                if got['bad']:
                    bad.append(('%d×%d→%d×%d' % (*size, *(goal or size)), '現在是%d×%d' % now, kind, got['key'], got['bad'][:3], got['high']))
        for station in ('intro', 'open', 'cpu', 'sync', 'lock', 'page', 'stream'):
            page.run('openStation(value); SETTLE();', station)
            for turn in range(110):
                look('停著')
                if page.run('return Boolean(guide.replay) && !document.querySelector("#again").hidden'):
                    page.run("document.querySelector('#again').click(); STEP(.8);")
                    if page.run('return guide.busy'):
                        look('動畫在跑')
                        page.run("document.querySelector('#again').click();")
                        look('暫停')
                        page.run("document.querySelector('#again').click(); SETTLE();")
                if page.run(ENDED):
                    break
                page.run("toStep(guide.index + 1); SETTLE();" if page.run('return guide.step.name') == 'CPU排程' else PLAY, turn)
        errors = page.errors
        page.close()
        return seen, bad, errors + lost
    bad, tall, count, straight, hung, faint = [], [], 0, {}, [], []
    for start, goal in TURNS:
        seen, found, errors = walk(start, goal)
        bad += found + ([(start, goal, errors)] if errors else [])
        count += len(seen)
        for size in (start, goal):
            if size not in straight:
                fresh, found, _ = walk(size, None)
                bad += found
                straight[size] = {key: value for (_, key), value in fresh.items()}
        for (size, key), (high, plates, lost, low) in seen.items():
            if key not in straight[size] or '｜true｜' in key:
                continue
            was, name = straight[size][key], ('%d×%d→%d×%d' % (*start, *goal), '現在是%d×%d' % size, key)
            if high - was[0] > 3:
                tall.append((*name, '高%d，一開始就這樣走是%d' % (high, was[0])))
            if [text for text in was[1] if text not in plates] if low else plates != was[1]:
                hung.append((*name, '看得到' + '、'.join(plates), '一開始就這樣走是' + '、'.join(was[1])))
            if lost and not low:
                hung.append((*name, '藏著' + '、'.join(lost)))
            elif lost:
                faint.append((size, key, lost))
    check('七站主線每一次停下來、動畫跑到一半、暫停的時候轉方向，說明、按鈕都在畫面裡也按得到（9種轉法，%d種畫面）' % count, not bad and count > 3000, bad)
    check('轉過去以後的說明卡，不會比一開始就用那個大小走到同一題還高', not tall, tall)
    check('轉過去以後，桌上的名牌跟一開始就用那個大小走到同一題一樣，沒有藏起來的', not hung, hung)
    check('手機橫放、網址列又還在的時候（高331和342），七站主線停下來，名牌也都看得到，沒有收起來', not faint, faint)


BRANCH = """window.PICKS = () => [...document.querySelectorAll('#acts button, #orders button, #causes button')].filter(node => !node.disabled && node.getClientRects().length);
  window.NAMED = () => PICKS().map(node => (node.closest('#acts') ? '' : node.closest('[id]').id + '：') + (node.innerText || node.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim());
  /* 標點跑到一行的最前面 */
  window.HEADS = () => { const out = []; for (const box of document.querySelectorAll('#say, #note, #twins figcaption, #causes button')) { if (!box.getClientRects().length) continue; const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT); for (let node; node = walk.nextNode();) for (let i = 1; i < node.length; i++) { if (!'，。？！）」、：；'.includes(node.data[i])) continue; const at = from => { const range = document.createRange(); range.setStart(node, from); range.setEnd(node, from + 1); return range.getBoundingClientRect(); }; const a = at(i), b = at(i - 1); if (a.width > 0 && a.top - b.top > 6) out.push('標點在行首：' + node.data.slice(Math.max(0, i - 8), i + 1)); } } return out; };
  window.HUNG = () => { const out = [], low = document.querySelector('#guide').getBoundingClientRect().top, high = document.querySelector('header').getBoundingClientRect().bottom, shown = []; for (const { node } of guide.labels) { if (!node.classList.contains('on') || node.classList.contains('tip')) continue; if (node.classList.contains('aside')) { out.push('藏著：' + node.textContent); continue; } const a = node.getBoundingClientRect(); if (a.left < -1 || a.right > innerWidth + 1 || a.top < high - 4 || a.bottom > low + 1) out.push('跑出去：' + node.textContent); for (const [text, b] of shown) if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) out.push('互相蓋住：' + node.textContent + '和' + text); shown.push([node.textContent, a]); } return out; };
  /* 從這一步的開頭照著按過去。按下去離開這一步就不用看 */
  window.FOLLOW = (station, index, path) => { if (app.station !== station || app.mode !== 'guide') { openStation(station); SETTLE(); } guide.steps[index].live = false; toStep(index); SETTLE(); for (const text of path) { const at = NAMED().indexOf(text); if (at < 0) return ['沒有這顆按鈕', text]; PICKS()[at].click(); SETTLE(); STEP(2); SETTLE(); if (guide.busy) return ['停不下來', text]; if (app.mode !== 'guide' || app.station !== station || guide.index !== index) return ['離開']; } return ['看', [guide.step.name, document.querySelector('#say').textContent, document.querySelector('#note').textContent, NAMED().join('／')].join('｜'), FITS().bad, HUNG(), HEADS(), NAMED()]; };"""


OVER = """window.OVER = () => { const out = [], low = document.querySelector('#guide').getBoundingClientRect().top, high = document.querySelector('header').getBoundingClientRect().bottom;
  const shown = [...document.querySelectorAll('#pins .on')].filter(node => { const style = getComputedStyle(node); return !node.classList.contains('aside') && !node.classList.contains('tip') && node.textContent.trim() && style.visibility !== 'hidden' && Number(style.opacity) > .5 && node.offsetWidth > 1; }).map(node => ({ name: (node.id || node.className.split(' ')[0]) + ' ' + node.textContent.trim(), box: node.getBoundingClientRect() }));
  shown.forEach((one, i) => { const a = one.box; if (a.left < -1 || a.right > innerWidth + 1 || a.top < high - 4 || a.bottom > low + 1) out.push('跑出去：' + one.name);
    for (const two of shown.slice(0, i)) { const b = two.box, w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (w > 1 && h > 1) out.push('疊到：' + two.name + '｜' + one.name + '，寬' + w.toFixed(1) + '高' + h.toFixed(1)); } });
  return out; };"""


def test_branches(browser):
    wrong, cut, heads, stuck, tiny, crossed, count = [], [], [], [], [], [], {}
    for width, height in [item[:2] for item in SCREENS] + [(640, 360), (667, 331), (750, 342)]:
        page = Page(browser, width, height)
        page.run(CLOCK + FITS + BRANCH + OVER + "document.head.append(Object.assign(document.createElement('style'), { textContent: '*, *::before, *::after { transition: none !important; animation: none !important; }' }));")
        for station in ('intro', 'open', 'cpu', 'sync', 'lock', 'page', 'stream'):
            page.run('openStation(value); SETTLE();', station)
            for index, name in enumerate(page.run('return guide.steps.map(step => step.name)')):
                seen, paths = set(), [[]]
                while paths and len(seen) < 25:
                    path = paths.pop(0)
                    got = page.run('return FOLLOW(...value)', [station, index, path])
                    where = ('%d×%d' % (width, height), station, name, '→'.join(path))
                    if got[0] == '離開':
                        continue
                    if got[0] != '看':
                        stuck.append((*where, got))
                        continue
                    if got[1] in seen:
                        continue
                    seen.add(got[1])
                    over = page.run('return OVER()')
                    crossed += [(*where, over)] if over else []
                    wrong += [(*where, got[2])] if got[2] else []
                    if got[3]:
                        (tiny if (width, height) in ((640, 360), (667, 331)) else cut).append((*where, got[3]))
                    heads += [(*where, got[4])] if got[4] else []
                    paths += [path + [text] for text in got[5]] if len(path) < 6 else []
                count[station] = count.get(station, 0) + len(seen)
        stuck += [(width, height, page.errors)] if page.errors else []
        page.close()
    total = sum(count.values())
    check('17種畫面大小，每一步能按的都按過（%d種畫面），說明和按鈕都看得到、按得到' % total, not wrong and total > 4000, (wrong, count))
    check('15種畫面大小，每一條岔路停下來，名牌都沒有藏著、跑出去、互相蓋住', not cut, cut)
    check('17種畫面大小，每一條岔路停下來，桌上的字（工作名牌、名牌、秒數、三條線、比較列）兩兩都沒有疊到', not crossed, crossed)
    check('每一條岔路的說明，標點都沒有跑到一行的最前面', not heads, heads)
    check('每一條岔路都停得下來，按鈕跟開頭走一樣，沒有程式錯誤', not stuck, stuck)
    check('640×360和667×331又窄又矮，每一條岔路停下來，名牌也都看得到，沒有收起來', not tiny, tiny)


TAUGHT = {
    'intro': ['程式（Program）', '作業系統（Operating System）', '系統呼叫（System Call）'],
    'open': ['資料（Data）', '程式（Program）', '行程（Process）', 'PID（Process ID）', '排程器（Scheduler）', '等待（Waiting）', '就緒（Ready）', '執行緒（Thread）'],
    'cpu': ['護衛效應（Convoy Effect）', 'CPU排程（CPU Scheduling）', '行程（Process'],
    'cpu+': ['飢餓（Starvation）', '時間量（Time Quantum）', '並行（Concurrency）', '平行（Parallelism）'],
    'sync': ['行程（Process）', '執行緒（Thread）', '競爭情況（Race Condition）', '程序同步（Synchronization）', '互斥鎖（Mutex）', '臨界區間（Critical Section）'],
    'lock': ['死結（Deadlock）'],
    'page': ['頁面置換（Page Replacement）'],
    'stream': ['等待（Waiting）', '就緒（Ready）', '號誌（Semaphore）', '生產者消費者問題（Producer-Consumer）', '暫存區（Buffer）'],
}
LOOKED = """window.MET = {}; window.RUSH = []; window.DENSE = []; const same = text => text.replace(/\\u00a0/g, ' ').replace(/\\u2060/g, '');
  window.LOOK = words => { const full = same(document.querySelector('#say').textContent + '｜' + document.querySelector('#note').textContent), names = [...new Set(full.match(/（[A-Za-z][A-Za-z -]*/g) || [])];
    if (names.length > 3 && !DENSE.includes(full)) DENSE.push(full);
    for (const id of ['say', 'note']) { const node = document.getElementById(id).firstChild; if (!node) continue; const map = [], flat = [...node.data].map((c, i) => [c, i]).filter(item => item[0] !== '\\u2060').map(item => { map.push(item[1]); return same(item[0]); }).join('');
      for (const word of words) { const at = flat.indexOf(word); if (at < 0) continue;
        let fine = getComputedStyle(node.parentNode).visibility === 'visible'; for (let up = node.parentNode; up && up !== document; up = up.parentNode) if (Number(getComputedStyle(up).opacity) < .9) fine = false;
        for (let i = at; i < at + word.length && fine; i++) { const range = document.createRange(); range.setStart(node, map[i]); range.setEnd(node, map[i] + 1); const box = range.getBoundingClientRect(); if (box.width < 1) continue; const x = box.left + box.width / 2, y = box.top + box.height / 2, top = x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight ? document.elementFromPoint(x, y) : null; fine = Boolean(top) && (top === node.parentNode || node.parentNode.contains(top)); }
        if (!fine) continue; if (guide.busy) { if (!RUSH.includes(word)) RUSH.push(word); continue; } MET[word] = MET[word] || document.querySelector('#count').textContent; } } };
  { const real = window.STEP; window.STEP = seconds => { for (let left = seconds; left > 0; left -= .25) { real(Math.min(.25, left)); if (window.WATCH) LOOK(WATCH); } }; }"""


TAPPED = [(320, 568), (320, 570), (320, 580), (320, 600), (320, 620), (350, 568), (360, 568), (375, 580), (320, 640), (330, 740), (340, 740), (350, 740), (360, 590), (360, 600), (360, 620), (360, 640), (360, 740), (375, 600), (375, 620), (375, 640), (375, 667), (390, 620), (390, 844), (412, 620), (412, 740), (667, 331), (750, 342), (667, 375), (640, 360), (844, 390), (1024, 576), (1024, 768), (1280, 720)]
NAMETAGS = """const out = [], pins = [...document.querySelectorAll('.pin.on.sort')].sort((one, two) => one.getBoundingClientRect().left - two.getBoundingClientRect().left), boxes = pins.map(node => node.getBoundingClientRect());
  if (pins.length !== 3) return ['名牌只有' + pins.length + '塊']; const low = document.querySelector('#guide').getBoundingClientRect().top, chip = document.querySelector('#chip-name.on'), ruler = app.scene.anchor('@tick0').y;
  pins.forEach((pin, i) => { const box = boxes[i], id = pin.dataset.id, spots = [];
    for (const x of [1.5, box.width / 4, box.width / 2, box.width * .75, box.width - 1.5]) for (const y of [1.5, box.height / 2, box.height - 1.5]) { const edge = x < 2 || x > box.width - 2, side = y < 2 || y > box.height - 2; if (!(edge && side)) spots.push([box.left + x, box.top + y, '外框']); }
    for (const part of pin.querySelectorAll('b, span')) { const text = document.createRange(); text.selectNodeContents(part); const r = text.getBoundingClientRect(); for (const x of [r.left + 1, r.left + r.width / 2, r.right - 1]) spots.push([x, r.top + r.height / 2, part.textContent]); }
    for (const [x, y, what] of spots) { const hit = document.elementFromPoint(x, y), got = hit && hit.closest('.pin'); if (got !== pin) out.push(id + '的' + what + '按到' + (got ? got.dataset.id : hit ? hit.id || hit.tagName : '外面')); }
    if (box.left < 2 || box.right > innerWidth - 2) out.push(id + '跑出畫面'); if (box.bottom > low || box.bottom > ruler) out.push(id + '蓋到尺或說明卡');
    const pile = app.scene.anchor('@' + id).x; if (pile < box.left || pile > box.right) out.push(id + '的名牌離開自己的方塊');
    if (Number(pin.dataset.turn) !== i + 1) out.push(id + '的號碼不對'); if (i && box.left - boxes[i - 1].right < 5.95) out.push(pins[i - 1].dataset.id + '和' + id + '只隔' + (box.left - boxes[i - 1].right).toFixed(1));
    if (chip) { const c = chip.getBoundingClientRect(); if (Math.min(c.right, box.right) - Math.max(c.left, box.left) > 1 && Math.min(c.bottom, box.bottom) - Math.max(c.top, box.top) > 1) out.push(id + '蓋到CPU'); } });
  return out;"""


def test_tapping(browser):
    crowded, astray, far = [], [], []
    EDGES = {'名字最右邊': "const r = document.createRange(); r.selectNodeContents(pin.querySelector('b')); const b = r.getBoundingClientRect(); return [b.right - 2, b.top + b.height / 2]",
             '外框左邊': "const b = pin.getBoundingClientRect(); return [b.left + 3, b.top + b.height / 2]", '外框右邊': "const b = pin.getBoundingClientRect(); return [b.right - 3, b.top + b.height / 2]"}

    PLACES = "return JSON.stringify([...document.querySelectorAll('.pin.on.sort')].map(node => { const box = node.getBoundingClientRect(); return [box.left, box.top]; }))"

    def look(page, where):
        last, same = None, 0
        for _ in range(100):
            now = page.run(PLACES)
            last, same = now, same + 1 if now == last else 1
            if same == 3:
                break
            page.page.wait_for_timeout(50)
        got = page.run(NAMETAGS) + ([] if same == 3 else ['名牌停不下來'])
        if got:
            crowded.append((*where, got))

    def press(page, pick, edge, where, pause):
        order = page.run('return table.state.order.slice()')
        x, y = page.run("const pin = guide.pins[value]; " + EDGES[edge], order[pick])
        (page.page.touchscreen.tap if where[0] < 1000 else page.page.mouse.click)(x, y)
        page.page.wait_for_timeout(pause)
        want = order[:pick - 1] + [order[pick], order[pick - 1]] + order[pick + 1:]
        if page.run('return table.state.order.slice()') != want:
            astray.append((*where, edge, '點' + order[pick], order, '應該是', want, '結果', page.run('return table.state.order.slice()')))

    def begin(page):
        page.run("toStep(guide.steps.findIndex(step => step.name === '換你排'));")
        page.page.wait_for_function("() => guide.sortable && [...document.querySelectorAll('#acts button')].some(node => node.textContent === '照這個順序做') && document.querySelectorAll('.pin.on.sort').length === 3", timeout=60000)

    def around(page, where, pause, edges):
        seen = set()
        for edge in edges:
            for turn in range(12):
                look(page, where)
                pick = 2 - turn % 2 if turn < 6 else 1 + turn % 2
                seen.add((''.join(page.run('return table.state.order')), pick))
                press(page, pick, edge, where, pause)
        if len(seen) != 12 and not astray:
            astray.append((*where, '只點到', sorted(seen)))
    for width, height in TAPPED:
        page = Page(browser, width, height, '?station=cpu&dpr=.2', has_touch=width < 1000, reduced_motion='reduce')
        page.page.locator('#guide button:visible:enabled').filter(has_text='圖片').first.click()
        page.page.wait_for_timeout(500)
        begin(page)
        page.page.wait_for_timeout(700)
        around(page, (width, height, '減少動態'), 220, EDGES)
        far += [(width, height, page.errors)] if page.errors else []
        page.close()
    for width, height in ((320, 568), (375, 580), (375, 667), (667, 331), (1280, 720)):
        page = Page(browser, width, height, '?station=cpu&dpr=.2', has_touch=width < 1000)
        page.page.locator('#guide button:visible:enabled').filter(has_text='圖片').first.click()
        page.page.wait_for_timeout(500)
        begin(page)
        page.page.wait_for_timeout(1500)
        around(page, (width, height, '一般動畫'), 1000, ['名字最右邊'])
        far += [(width, height, page.errors)] if page.errors else []
        page.close()
    check('33種畫面大小，第1站自己排的時候，三塊名牌中間留得出空隙，從頭到尾每個地方按下去都是它自己，也沒有離開自己的方塊、沒有蓋到CPU、尺、說明卡（6種順序）', not crowded, crowded)
    check('真的點在名牌的左邊、右邊、名字最後一個字，往前移的都是點到的那一件，不是旁邊那一件（6種順序，每一種的第2塊和第3塊都點，減少動態33種大小，一般動畫5種）', not astray, astray)
    page = Page(browser, 320, 568, '?dpr=.2', has_touch=True, reduced_motion='reduce')

    def click(*words):
        for word in words:
            page.page.locator('#guide button:visible:enabled, #start:visible').filter(has_text=word).first.click(timeout=30000)
            page.page.wait_for_timeout(260)
    crowded, astray = [], []
    page.page.wait_for_timeout(500)
    click('打開主機', 'SSD', '打開影片', '換誰', '誰安排', '遇到什麼', '第1站', '圖片', '看電腦原本', '把CPU拿到桌上', '變成方塊', '開始做', '為什麼等了', '最後面', '直接看結果', '大家平均', '三條線', '換個順序')
    page.page.wait_for_timeout(700)
    ways = [('從首頁按過來', lambda: None)]
    for size in ((360, 640), (375, 667), (667, 331), (320, 568)):
        ways.append(('轉成%d×%d' % size, lambda size=size: turned(page, size, 700)))
    ways += [('上一步再回來', lambda: (page.page.locator('#guide button[aria-label="上一步"]').click(), page.page.wait_for_timeout(500), click('換個順序'))), ('做完再試一次', lambda: (click('照這個順序做'), page.page.wait_for_timeout(900), click('再試一次')))]
    for way, go in ways:
        go()
        page.page.wait_for_timeout(700)
        look(page, (320, 568, way))
        press(page, 1, '名字最右邊', (320, 568, way), 300)
        look(page, (320, 568, way, '點完'))
    check('從首頁一路按到自己排，中途換四種視窗大小、上一步再回來、做完再試一次，名牌都分得開，點到誰就移誰', not crowded and not astray and not page.errors, (crowded, astray, page.errors))
    check('自己排順序的時候沒有程式錯誤', not far, far)
    page.close()


def test_crowd(browser):
    crossed, passing, total = [], [], 0
    still = "document.head.append(Object.assign(document.createElement('style'), { textContent: '*, *::before, *::after { transition: none !important; animation: none !important; }' }));"
    for width, height in TAPPED[1:8] + [(412, 740)]:
        page = Page(browser, width, height)
        page.run(CLOCK + FITS + BRANCH + OVER + still + "openStation('cpu'); SETTLE(); HIT('圖片'); SETTLE();")
        for index, name in enumerate(page.run('return guide.steps.map(step => step.name)')):
            seen, paths = set(), [[]]
            while paths and len(seen) < 25:
                path = paths.pop(0)
                got = page.run('return FOLLOW(...value)', ['cpu', index, path])
                if got[0] != '看' or got[1] in seen:
                    continue
                seen.add(got[1])
                over = page.run('return OVER()')
                crossed += [(width, height, name, '→'.join(path), over)] if over else []
                paths += [path + [text] for text in got[5]] if len(path) < 6 else []
            total += len(seen)
        crossed += [(width, height, page.errors)] if page.errors else []
        page.close()
    check('第1站另外8種直式大小，每一條岔路停下來（%d種畫面），桌上的字兩兩都沒有疊到' % total, not crossed and total > 250, (crossed, total))
    for width, height in ((320, 568), (360, 568), (375, 667), (667, 331), (750, 342), (1024, 576), (1024, 768), (1280, 720)):
        page = Page(browser, width, height)
        page.run(CLOCK + FITS + BRANCH + OVER + still + """window.HELD = new Map(); window.LONG_OVER = []; const real = window.STEP, card = document.querySelector('#guide'); let tall = 0; window.STEP = seconds => { for (let left = seconds; left > 1e-6; left -= .1) { if (tall !== card.offsetHeight) { tall = card.offsetHeight; layout(); } real(Math.min(.1, left)); const now = OVER(), names = now.map(text => guide.step.name + ' ' + text.replace(/[\\d.]+/g, '#')); for (const key of [...HELD.keys()]) if (!names.includes(key)) HELD.delete(key); names.forEach((key, i) => { HELD.set(key, (HELD.get(key) || 0) + 1); if (HELD.get(key) === 5) LONG_OVER.push(guide.step.name + ' ' + now[i]); }); } }; openStation('cpu'); SETTLE();""")
        for turn in range(110):
            if page.run('return guide.step.name') == 'CPU排程':
                break
            page.run(PLAY, turn)
        page.run("GO('CPU排程'); HIT('短的一直來'); SETTLE(); HIT('輪流'); SETTLE(); HIT('2秒'); SETTLE();")
        got = page.run('return LONG_OVER')
        passing += [(width, height, got)] if got or page.errors else []
        page.close()
    check('第1站和1+的動畫途中，8種畫面大小，桌上的字沒有疊在一起超過0.5秒', not passing, passing)


def test_words(browser):
    missed, rushed, dense, paths, both, shown = [], [], [], [], [], {}
    still = "document.head.append(Object.assign(document.createElement('style'), { textContent: '*, *::before, *::after { transition: none !important; animation: none !important; }' }));"
    for width, height in ((1280, 720), (1024, 576), (375, 667), (320, 568), (844, 390)):
        page = Page(browser, width, height)
        page.run(CLOCK + LOOKED + still)
        for station in ('intro', 'open', 'cpu', 'sync', 'lock', 'page', 'stream'):
            page.run("window.WATCH = value[1]; window.MET = {}; openStation(value[0]); SETTLE();", [station, TAUGHT[station]])
            for turn in range(110):
                if page.run(ENDED) or page.run('return guide.step.name') == 'CPU排程':
                    break
                page.run(PLAY, turn)
                page.run('LOOK(WATCH)')
            page.run('LOOK(WATCH)')
            met = page.run('return MET')
            missed += [(width, height, station, word) for word in TAUGHT[station] if word not in met]
            shown.update({(PLACE[station], word): at for word, at in met.items()})
        page.run("window.WATCH = value; window.MET = {}; openStation('cpu'); SETTLE(); toStep(AT('CPU排程')); SETTLE(); HIT('短的一直來'); SETTLE(); LOOK(WATCH); HIT('輪流'); SETTLE(); LOOK(WATCH); HIT('2秒'); SETTLE(); LOOK(WATCH);", TAUGHT['cpu+'])
        met = page.run('return MET')
        missed += [(width, height, '1+', word) for word in TAUGHT['cpu+'] if word not in met]
        shown.update({('1+', word): at for word, at in met.items()})
        for way, moves in {'自己排到最好': ['P2,P3,P1'], '另一種最好的': ['P3,P2,P1'], '看更好的排法': ['P2,P1,P3', '看看更好的排法'], '沒有改就看更好的': ['P1,P2,P3', '看看更好的排法'], '再試一次才排到': ['P2,P1,P3', '再試一次', 'P3,P2,P1']}.items():
            page.run("window.WATCH = value; window.MET = {}; openStation('cpu'); SETTLE(); toStep(AT('換你排')); SETTLE();", TAUGHT['cpu'])
            for move in moves:
                if ',' in move:
                    page.run("reorder(value.split(',')); SETTLE();", move)
                    page.run(MAIN + 'LOOK(WATCH);')
                else:
                    page.run('PRESS(value); SETTLE(); LOOK(WATCH);', move)
            near = page.run('return MET')
            for _ in range(8):
                if page.run('return guide.step.name') == 'CPU排程':
                    break
                page.run("(document.querySelector('#acts .main') || [...document.querySelectorAll('#acts .choice')].find(node => ['一樣第30秒', '影片'].includes(node.textContent))).click(); SETTLE(); LOOK(WATCH);")
            met = page.run('return MET')
            if '護衛效應（Convoy Effect）' not in near or any(word not in met for word in TAUGHT['cpu']):
                paths.append((width, height, way, near, met))
        for way, moves, who in (('照著做', ['3段', '播放拿走一段', '把牌交出去'], '下載就可以繼續'), ('自己按到下載在等', ['我自己按按看', '下載一段', '下載一段', '下載一段', '下載一段', '播放一段'], '下載就可以繼續'), ('自己按到播放在等', ['我自己按按看', '播放一段', '下載一段'], '播放就可以繼續')):
            page.run("window.WATCH = value; window.MET = {}; openStation('stream'); SETTLE(); guide.steps[AT('牌拿光了')].live = false; toStep(AT('牌拿光了')); SETTLE();", ['等待（Waiting）', '就緒（Ready）', '不用一直問', '排隊等CPU'])
            for move in moves:
                page.run('HIT(value); SETTLE(); STEP(1); SETTLE(); LOOK(WATCH);', move)
            met, say = page.run("return [MET, document.querySelector('#say').textContent]")
            if len(met) != 4 or who not in say:
                both.append((width, height, way, say, met))
        rushed += [(width, height, word) for word in page.run('return RUSH')]
        dense += [(width, height, text) for text in page.run('return DENSE')]
        if page.errors:
            missed.append((width, height, page.errors))
        page.close()
    print('名詞第一次看得到的地方：' + '、'.join(place + ' ' + at + ' ' + word + ('' if word.endswith('）') else '…）') for (place, word), at in shown.items()), flush=True)
    check('5種畫面大小，照橘色按鈕走完每一站，該認識的名詞中文和英文都真的看得到', not missed, missed)
    check('名詞都是動畫停下來才出現，不用一邊看一邊讀', not rushed, rushed)
    check('一張說明卡最多三個英文名詞', not dense, dense)
    check('第1站五條路（自己排到最好的兩種、看更好的排法、沒改就看、再試一次才排到），都會在剛看完的時候講護衛效應', not paths, paths)
    check('第4站下載在等和播放在等，兩個方向都說得出等待和就緒，也說了不用一直問、還要排隊等CPU', not both, both)


def test_sorted(browser):
    wrong = []
    for width, height in [item[:2] for item in SCREENS] + [(640, 360), (667, 331), (750, 342)]:
        page = Page(browser, width, height, '?station=cpu')
        page.run(CLOCK + FITS + BRANCH + "document.head.append(Object.assign(document.createElement('style'), { textContent: '*, *::before, *::after { transition: none !important; animation: none !important; }' }));" + """
          window.ROWS = () => { const out = []; for (const id of ['say', 'note']) { const node = document.getElementById(id).firstChild; let last = null, row = ''; for (let i = 0; node && i <= node.length; i++) { const range = document.createRange(); if (i < node.length) { range.setStart(node, i); range.setEnd(node, i + 1); } const box = i < node.length ? range.getBoundingClientRect() : { top: Infinity, width: 1 }; if (box.width < .5) continue; if (last !== null && box.top > last + 4) { if (row.trim().length < 2) out.push(row); row = ''; } last = box.top; row += node.data[i] || ''; } } return out; };""")
        for order in ORDERS:
            page.run("GO('換你排'); reorder(value);", list(order))
            page.run(MAIN)
            for press in ('', '更好的排法'):
                if press and not page.run("return [...document.querySelectorAll('#acts button')].some(node => node.textContent.includes(value))", press):
                    continue
                if press:
                    page.run('HIT(value); SETTLE();', press)
                got = page.run('return [FITS().bad, HUNG(), HEADS(), ROWS()]')
                if any(got):
                    wrong.append((width, height, order, press, got))
        if page.errors:
            wrong.append((width, height, page.errors))
        page.close()
    check('17種畫面大小，自己排的6種順序做完、再看更好的排法：標點沒有自己掉到下一行，名牌和按鈕都看得到', not wrong, wrong)


def test_gate(browser):
    GATES = """const high = document.querySelector('header').getBoundingClientRect().bottom, low = document.querySelector('#guide').getBoundingClientRect().top;
      return [...document.querySelectorAll('.plate.ask')].map(node => { const box = node.getBoundingClientRect(), look = getComputedStyle(node), at = (x, y) => { const hit = document.elementFromPoint(box.left + box.width * x, box.top + box.height * y); return hit === node; };
        return { to: node.dataset.to, name: node.textContent, seen: Number(look.opacity) > .95 && look.visibility === 'visible', hit: at(.5, .5) && at(.1, .3) && at(.9, .7), inside: box.left >= 0 && box.right <= innerWidth && box.top >= high && box.bottom <= low, spot: [box.left + box.width / 2, box.top + box.height / 2], high: box.height }; })"""
    wrong, moved = [], []
    for start, ways in (((667, 375), [(844, 390), (667, 375), (375, 667), (667, 375)]), ((375, 667), [(667, 375)]), ((844, 390), [(667, 375)]), ((667, 331), []), ((740, 360), [(360, 740)])):
        for quiet in ((True, False) if start in ((667, 375), (375, 667)) else (True,)):
            page = Page(browser, *start, '?dpr=.2', reduced_motion='reduce' if quiet else 'no-preference')
            page.page.click('#start')
            for _ in range(40):
                page.page.wait_for_function("() => app.mode === 'guide' && !guide.busy && !app.scene.moving && document.querySelectorAll('#acts button').length", timeout=120000)
                if page.run('return guide.index === guide.steps.length - 1'):
                    break
                page.run("const all = [...document.querySelectorAll('#acts button')]; (all.find(node => node.textContent === 'SSD') || document.querySelector('#acts .main')).click();")
                page.page.wait_for_timeout(250)
            for turn, size in enumerate([start] + ways):
                if turn:
                    turned(page, size, 100)
                page.page.wait_for_timeout(2200)
                gates = page.run(GATES)
                if [gate['to'] for gate in gates] != ['cpu', 'sync', 'page', 'stream'] or not all(gate['seen'] and gate['hit'] and gate['inside'] and gate['high'] >= 26 for gate in gates):
                    wrong.append(('%d×%d開始' % start, '現在是%d×%d' % size, '減少動態' if quiet else '一般動畫', gates))
            last = page.run('return guide.index')
            for number, name in enumerate(('cpu', 'sync', 'page', 'stream') if quiet and start in ((667, 375), (375, 667), (667, 331)) else ()):
                for way in ('click', 'keyboard'):
                    page.run("if (app.station !== 'intro') openStation('intro'); toStep(value);", last)
                    page.page.wait_for_timeout(2600)
                    gate = page.run(GATES)[number]
                    if way == 'click':
                        page.page.mouse.click(*gate['spot'])
                    else:
                        for _ in range(40):
                            page.page.keyboard.press('Tab')
                            if page.run('return document.activeElement.dataset.to === value && document.activeElement.classList.contains("ask")', name):
                                break
                        page.page.keyboard.press('Enter')
                    page.page.wait_for_timeout(500)
                    got = page.run('return [app.mode, app.station, guide.index]')
                    if got != ['guide', name, 0]:
                        moved.append(('%d×%d' % start, '減少動態' if quiet else '一般動畫', name, way, got))
            if page.errors:
                moved.append((start, page.errors))
            page.close()
    check('導覽的四個入口，從首頁一路按過來、轉方向再轉回來，真的畫面上都看得到也按得到（5種開始的大小，667×375和375×667也看一般動畫）', not wrong, wrong)
    check('導覽的四個入口，用滑鼠按、用Tab和Enter，都真的走到寫的那一站', not moved, moved)


def test_dragging(browser):
    ORDER = "return table.state.order.slice()"
    WHERE = "return Object.fromEntries(Object.entries(guide.pins).map(([id, node]) => { const box = node.getBoundingClientRect(); return [id, [box.left + box.width / 2, box.top + box.height / 2]]; }))"
    wrong = []
    for width, height, way in ((1280, 720, 'mouse'), (375, 667, 'touch'), (667, 375, 'touch'), (1280, 720, 'keyboard')):
        page = Page(browser, width, height, '?station=cpu&dpr=.2', has_touch=way == 'touch', reduced_motion='reduce')
        hand = page.context.new_cdp_session(page.page)

        def touch(kind, *at):
            hand.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': at[0], 'y': at[1]}] if at else []})

        def drag(start, end, drop=True):
            path = [(start[0] + (end[0] - start[0]) * i / 8, start[1] + (end[1] - start[1]) * i / 8) for i in range(9)]
            if way == 'mouse':
                page.page.mouse.move(*path[0])
                page.page.mouse.down()
                for at in path[1:]:
                    page.page.mouse.move(*at)
                page.page.mouse.up()
                return
            touch('touchStart', *path[0])
            for at in path[1:]:
                touch('touchMove', *at)
            if drop:
                touch('touchEnd')

        def begin():
            page.run("toStep(guide.steps.findIndex(step => step.name === '換你排'));")
            page.page.wait_for_function("() => guide.sortable && [...document.querySelectorAll('#acts button')].some(node => node.textContent === '照這個順序做')", timeout=60000)
            page.page.wait_for_timeout(900)
        for target in ORDERS:
            begin()
            for turn in range(6):
                now, spots = page.run(ORDER), page.run(WHERE)
                if now == list(target):
                    break
                slot = next(i for i in range(3) if now[i] != target[i])
                if way == 'keyboard':
                    page.run('guide.pins[value].focus()', target[slot])
                    page.page.keyboard.press('ArrowLeft')
                else:
                    goal = spots[now[slot]]
                    drag(spots[target[slot]], (goal[0] - 12, goal[1]))
                page.page.wait_for_timeout(700)
            got = page.run(ORDER)
            held = page.run("return [table.state.held, document.body.classList.contains('carrying')]")
            page.run("[...document.querySelectorAll('#acts button')].find(node => node.textContent === '照這個順序做').click()")
            page.page.wait_for_function("() => guide.step.name === '比比看' && !guide.busy && document.querySelectorAll('#acts button').length", timeout=60000)
            right, words = page.run("const plan = simulateManual(CPU_JOBS, value); return [plan.avgWaiting, document.querySelector('#say').textContent]", list(target))
            if got != list(target) or held != [None, False] or str(round(right, 1)).removesuffix('.0') + '秒' not in words:
                wrong.append((width, height, way, target, got, held, right, words))
        if way == 'touch':
            begin()
            was, spots = page.run(ORDER), page.run(WHERE)
            drag(spots[was[2]], spots[was[0]], drop=False)
            turned(page, (height, width), 700)
            touch('touchCancel')
            page.page.wait_for_timeout(700)
            after = page.run("return [table.state.held, document.body.classList.contains('carrying'), table.state.order.slice().sort().join()]")
            tidy = page.run(FITS + 'return FITS().bad')
            spots, was = page.run(WHERE), page.run(ORDER)
            drag(spots[was[1]], (spots[was[0]][0] - 12, spots[was[0]][1]))
            page.page.wait_for_timeout(700)
            if after != [None, False, 'P1,P2,P3'] or tidy or page.run(ORDER) != [was[1], was[0], was[2]]:
                wrong.append((width, height, way, '拖到一半轉過去', after, tidy, was, page.run(ORDER)))
        if page.errors:
            wrong.append((width, height, page.errors))
        page.close()
    check('第1站六種順序都真的用滑鼠拖、手指拖、鍵盤排得出來，按下去算的就是那一種，拖到一半轉方向也不會卡在手上', not wrong, wrong)


def test_ink(browser):
    INK = """const s = table.stage.pages.state, on = kind => kind.visible === undefined ? null : kind; return { ink: s.ink, leave: s.leave, kept: s.kept, how: s.how, ram: s.ink > .5 && s.leave < .5, ssd: s.kept > .5, plates: PLATE(), say: document.querySelector('#say').textContent, note: document.querySelector('#note').textContent }"""
    wrong = []
    for width, height, quiet in ((375, 667, True), (1280, 720, False), (667, 375, False)):
        for how, word in (('drop', '直接丟掉'), ('save', '先存回SSD')):
            page = Page(browser, width, height, reduced_motion='reduce' if quiet else 'no-preference')
            page.run(CLOCK + TRUTH + DESK + REACH + "const settle0 = SETTLE; window.SETTLE = () => { settle0(); for (let i = 0; i < 12; i++) T1(); };")
            where = '%d×%d，%s' % (width, height, word)
            page.run("openStation('page'); toStep(AT('畫一筆')); SETTLE(); HIT('畫一筆'); SETTLE(); HIT(value); SETTLE();", word)
            want = {'ram': False, 'ssd': how == 'save'}

            def same(name, scene=want, says=None):
                now = page.run(INK)
                if any(now[key] != scene[key] for key in scene) or (says and says not in now['say'] + now['note']):
                    wrong.append((where, name, now))
            same('8/9結果')
            page.run("HIT('這些東西叫什麼'); SETTLE();")
            same('接到9/9')
            page.run("HIT('對照專有名詞'); SETTLE();")
            same('打開專有名詞', {'ram': True, 'ssd': False}, '剛畫完、還沒存的那一刻')
            if not any('改過的分頁' in text for text in page.run('return PLATE()')):
                wrong.append((where, '打開專有名詞，沒有標改過的那一份', page.run('return PLATE()')))
            if len(page.run('return PLATE()')) != 4:
                wrong.append((where, '四個名詞沒有都看得到', page.run('return PLATE()')))
            page.run("HIT('收起專有名詞'); SETTLE();")
            same('收起專有名詞')
            page.run("toStep(guide.index - 1, true); SETTLE();")
            same('退回8/9')
            page.run("document.querySelector('#again').click(); SETTLE();")
            same('8/9重播')
            page.run("HIT('這些東西叫什麼'); SETTLE();")
            same('重播後接到9/9')
            page.run("toStep(guide.index - 1, true); SETTLE(); HIT('換另一種試試'); SETTLE(); HIT(value); SETTLE(); HIT('這些東西叫什麼'); SETTLE();", '直接丟掉' if how == 'save' else '先存回SSD')
            same('換另一種再接到9/9', {'ram': False, 'ssd': how != 'save'})
            if page.errors:
                wrong.append((where, page.errors))
            page.close()
    check('第3站畫的那一筆：丟掉、先存，接到9/9、開關專有名詞、退回、重播、換另一種，桌上的SSD和記憶體都接得起來，換成還沒存的那一刻會說', not wrong, wrong)


def stations_on_disk():
    found = {}
    for path in sorted(HERE.parent.glob('task*/index.html')):
        found[path.parent.name[4:]] = re.search(r'id="to-lab" href="\.\./index\.html\?station=(\w+)"', path.read_text(encoding='utf-8')).group(1)
    return found


ENTRIES = {
    'cpu': ('誰先執行', {'pumpFar'}, '先選一個'),
    'sync': ('少算', {'pumpFar', 'ramFar'}, '少了一張'),
    'page': ('記憶體滿了', {'ramFar', 'ssdFar'}, '放不下'),
    'stream': ('影片轉圈圈', {'pumpFar', 'ramFar'}, '又轉圈圈'),
}


def test_entries(browser):
    disk = stations_on_disk()
    check('要檢查的主站跟資料夾對得起來，一站都沒有漏', list(disk.values()) == list(ENTRIES), (disk, list(ENTRIES)))
    wrong, moved, home = [], [], []
    for width, height in [item[:2] for item in SCREENS] + [(640, 360), (740, 360), (932, 430)]:
        page = Page(browser, width, height)
        page.run(CLOCK)
        begin = "openStation('intro'); SETTLE(); toStep(AT('換你來當')); SETTLE(); STEP(.3);"
        page.run(begin)
        plates = page.run("""return [...document.querySelectorAll('.plate')].map(node => { const box = node.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2, top = document.elementFromPoint(x, y);
          return [node.textContent, node.dataset.to || '', node.tagName, node.classList.contains('on') && !node.classList.contains('aside'), top === node, box.left >= 0 && box.right <= innerWidth && box.bottom <= document.querySelector('#guide').getBoundingClientRect().top]; })""")
        if len(plates) != len(disk):
            wrong.append((width, height, '數量', [item[0] for item in plates]))
        for number, name in disk.items():
            words, parts, first = ENTRIES[name]
            mine = [item for item in plates if item[0].startswith(number + ' ')]
            if len(mine) != 1 or words not in mine[0][0] or mine[0][2] != 'BUTTON' or not all(mine[0][3:]):
                wrong.append((width, height, number, name, mine))
                continue
            index = plates.index(mine[0])
            for way in ('click', 'keyboard'):
                page.run(begin)
                lit = page.run("const node = document.querySelectorAll('.plate')[value]; node.focus(); STEP(.5); const seen = [].concat(app.scene.debug.st.hover); return [seen, document.querySelector('#note').textContent]", index)
                if set(lit[0]) != parts or '照順序玩' in lit[1]:
                    wrong.append((width, height, name, '亮起來的零件', lit))
                if way == 'click':
                    page.run("document.querySelectorAll('.plate')[value].click(); SETTLE();", index)
                else:
                    page.page.keyboard.press('Enter')
                    page.run('SETTLE();')
                got = page.run('return [app.mode, app.station, guide.step && guide.step.name, app.scene.debug.st.hover]')
                if got[:2] != ['guide', name] or got[2] != first or got[3] is not None:
                    moved.append((width, height, name, way, got))
        if page.errors:
            wrong.append((width, height, page.errors))
        page.close()
    page = Page(browser, 1280, 720)
    page.run(CLOCK)
    for number, name in disk.items():
        page.run("goHome(); STEP(1); document.querySelector('#stations [data-station=\"' + value + '\"]').click(); SETTLE();", name)
        got = page.run('return [app.station, guide.step && guide.step.name]')
        page.run("goHome(); STEP(1); document.querySelector('#steps button[data-chapter=\"' + value + '\"]').click(); SETTLE();", number)
        chapter = page.run('return [app.station, guide.step && guide.step.name]')
        if got != [name, ENTRIES[name][2]] or chapter[0] != name:
            home.append((number, name, got, chapter))
    page.close()
    check('導覽最後，每一個主站都有一個入口，寫的是那一站的問題，會用到的零件一起亮，17種畫面都看得到也點得到', not wrong, wrong)
    check('導覽最後的入口用滑鼠和鍵盤都真的會走到那一站的第一步，亮的零件也收掉', not moved, moved)
    check('首頁下面和上面的章節列，每一個主站也都走得到同一站', not home, home)


def test_intro(browser):
    page = Page(browser, 1280, 720)
    page.run(CLOCK)
    page.run("window.CARDS = () => app.scene.debug.scene.children.filter(node => node.renderOrder === 7 && node.visible).length; document.querySelector('#start').click(); SETTLE();")
    check('按「打開主機」真的會打開側板，看到主機裡面', page.run("return app.station === 'intro' && app.camera === 'tour' && app.scene.debug.G.Door.rotation.y > 1.5"), page.run('return [app.station, app.camera, app.scene.debug.G.Door.rotation.y]'))
    tags = page.run("return [...document.querySelectorAll('.plate.on')].map(node => node.textContent)")
    check('先猜檔案放在哪裡，三個零件都有名牌可以點', tags == ['CPU', '記憶體', 'SSD'] and '猜一個' in said(page), (tags, said(page)))
    told = []
    for name in ('CPU', '記憶體'):
        page.run('PRESS(value); STEP(.3);', name)
        told.append((said(page), page.run("return document.querySelectorAll('#acts .choice').length")))
    check('猜錯會說那個零件做什麼，還可以再猜', '負責做事' in told[0][0] and '一關機就清空' in told[1][0] and all(count == 3 for _, count in told), told)
    hits = page.run("""const c = document.querySelector('#c'); c.setPointerCapture = () => {}; const seen = [];
      for (const [name, dx, dy] of [['cpu', 0, 0], ['ram', 0, 40], ['ssd', 0, 0]]) { const at = app.scene.anchor(name); const spot = { clientX: at.x + dx, clientY: at.y + dy, bubbles: true };
        c.dispatchEvent(new PointerEvent('pointermove', spot)); const hand = c.style.cursor; for (const type of ['pointerdown', 'pointerup']) c.dispatchEvent(new PointerEvent(type, spot)); seen.push([name, hand, document.querySelector('#say').textContent]); }
      return seen""")
    check('真的點主機裡的CPU、記憶體、SSD，各自有各自的回答，水管不會搶走', ['負責做事' in hits[0][2], '一關機就清空' in hits[1][2], '放在SSD' in hits[2][2]] == [True] * 3 and all(hit[1] == 'pointer' for hit in hits), hits)
    page.run('SETTLE();')

    check('直接點3D零件也可以答對，檔案小卡出現在SSD', '放在SSD' in said(page) and page.run('return CARDS()') == 1, said(page))
    page.run(MAIN)
    check('打開影片是複製一份到記憶體，SSD那份還在，也分得出影片是資料、播放器是程式，用到的才搬', page.run('return CARDS()') == 2 and all(word in said(page) for word in ('RAM', '還留在SSD', '影片是資料，播放器是程式', '用到的部分', '關機就清空')), said(page))
    page.run(MAIN)
    check('CPU照著程式的指令做，從記憶體一次拿一小份', '程式（Program）的指令' in said(page) and '只從記憶體拿一小份' in said(page) and page.run('return app.scene.view.cooler') < .1, said(page))
    page.run(MAIN)
    check('最後才說作業系統是軟體不是零件，也說了System Call', all(word in said(page) for word in ('作業系統（Operating System）', 'OS是軟體，不是零件', '也要靠CPU', '系統呼叫（System Call）')), said(page))
    page.run(MAIN)
    check('導覽最後的說明不會說每個零件各管一件事，橘色按鈕接第1站', '好幾個零件一起配合' in said(page) and '各有一個' not in said(page) and '第1站' in page.text('#acts'), said(page))
    page.run("goHome(); STEP(.5);")
    check('看完導覽，首頁按鈕換成第1站', page.text('#start') == '開始第1站' and not page.page.is_visible('#first'), page.text('#start'))
    page.run("openStation('intro'); SETTLE(); PRESS('SSD'); SETTLE(); toStep(AT('換你來當'), true); SETTLE(); [...document.querySelectorAll('.plate')].find(node => node.textContent.startsWith('3')).click(); SETTLE();")
    check('點零件上的問題會到那一站，小卡也收掉了', page.run("return app.station === 'page' && CARDS() === 0"))
    tap(page, 'intro', 120)
    check('打開主機：沒有程式錯誤', page.errors == [], page.errors)
    page.close()


OPENED = """window.OPEN = () => { const gear = table.stage.open, now = gear.now(), state = gear.state; return { at: state.at, life: now.life, spot: now.spot, line: now.line, reading: now.reading, cut: now.cut, play: now.play, down: now.down, shared: now.shared, clock: [...state.clock], who: state.who, say: document.querySelector('#say').textContent, note: document.querySelector('#note').textContent, plates: [...document.querySelectorAll('.plate.on:not(.tip)')].map(node => node.textContent) }; };
  /* 每走一格就記一次：CPU上有幾張牌、哪一個的秒數在走、托盤還在不在記憶體 */
  window.TAPE = []; window.ODD = []; const real = window.STEP; window.STEP = seconds => { for (let left = seconds; left > 0; left -= .1) { const old = table.stage.open.state.clock.slice(); real(Math.min(.1, left)); const now = OPEN(); if (!guide.busy) { const waits = now.spot.flatMap((spot, i) => spot === 'wait' ? [i] : []), done = now.plates.includes('檔案讀好了'); if (waits.length > (now.reading === null ? 0 : 1) || (waits.length && (waits[0] !== now.reading || done)) || (done && now.reading !== null)) ODD.push([guide.step.name, now.at, now.spot, now.reading, now.say, now.plates]); }
    TAPE.push({ at: now.at, cpu: now.spot.filter(spot => spot === 'cpu').length, out: now.spot.some(spot => spot && spot !== 'home'), on: now.spot.indexOf('cpu'), moved: now.clock.map((value, i) => value > old[i] + 1e-6), life: now.life, wait: now.spot.indexOf('wait') }); } };
  window.TO = name => { toStep(AT(name)); SETTLE(); };"""
REACHED = """const gear = table.stage.open, out = [], sizes = {}, canvas = document.querySelector('#c'), ray = new app.scene.debug.THREE.Raycaster();
  for (const id of gear.touching()) { const box = gear.outline(id).map(app.scene.project), mid = { x: box.reduce((sum, p) => sum + p.x, 0) / 4, y: box.reduce((sum, p) => sum + p.y, 0) / 4 };
    sizes[id] = [Math.round(Math.min(Math.hypot(box[0].x - box[1].x, box[0].y - box[1].y), Math.hypot(box[2].x - box[3].x, box[2].y - box[3].y))), Math.round(Math.abs((box[0].y + box[1].y - box[2].y - box[3].y) / 2))];
    for (const [k, p] of [mid, ...box].entries()) { const x = k ? mid.x + (p.x - mid.x) * .8 : p.x, y = k ? mid.y + (p.y - mid.y) * .8 : p.y, top = document.elementFromPoint(x, y);
      if (top !== canvas) { out.push(id + (k ? '的角' : '的中間') + '被' + (top ? top.id || top.textContent.slice(0, 8) : '畫面外') + '擋住'); continue; }
      ray.setFromCamera(new app.scene.debug.THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), app.scene.debug.camera); const hit = table.stage.hit(ray); if (hit !== id && !(k === 0 && id.startsWith('proc') && ['down', 'play', 'share'].includes(hit)) && !(id === 'proc' + gear.state.who && ['down', 'play', 'share'].includes(hit))) out.push(id + (k ? '的角' : '的中間') + '點到' + hit); } }
  return [out, sizes];"""


def test_open(browser):
    page = Page(browser, 1280, 720)
    page.run(CLOCK + OPENED)
    page.run("openStation('intro'); SETTLE(); PRESS('SSD'); SETTLE(); toStep(AT('換你來當'), true); SETTLE();")
    ways = page.run("return [...document.querySelectorAll('#acts button')].map(node => [node.className, node.textContent])")
    page.run("PRESS('程式打開後，發生了什麼？'); SETTLE();")
    check('第0站最後：橘色按鈕還是第1站，旁邊多一個選讀的入口，按了真的到0+', ways == [['choice', '程式打開後，發生了什麼？'], ['main', '第1站：誰先執行？']] and page.run('return [app.station, guide.step.name]') == ['open', '打開播放器'], ways)

    FILES = "return ['app', 'film'].map(name => { const mesh = table.stage.open.vital[name === 'app' ? 0 : 1]; return [mesh.visible, ...mesh.position.toArray().map(value => Math.round(value * 100))]; })"
    files = page.run(FILES)
    page.run("guide.step.touch('film'); SETTLE();")
    film = page.run('return OPEN()')
    page.run("guide.step.touch('app'); SETTLE();")
    first = page.run('return OPEN()')
    check('第1步：點影片會說它是資料、自己不會播，記憶體還是空的；點播放器才多出一個行程，兩個檔案都還留在SSD', '資料（Data）' in film['say'] and film['life'] == [0, 0, 0] and first['life'] == [1, 0, 0] and '行程（Process）' in first['say'] and '程式（Program）' in first['note'] and {'程式 Program', '資料 Data', '行程 Process'} <= set(first['plates']) and page.run(FILES) == files, (film, first))

    wrong = []
    for text, lead in (('會，變兩份', '跟你猜的不一樣'), ('不會，還是一份', '猜對了'), ('直接看答案', 'SSD還是一份')):
        page.run('TO(value[0]); const count = value[1]; PRESS(count); SETTLE();', ['再打開一次', text])
        got = page.run('return OPEN()')
        if got['life'] != [1, 1, 0] or not got['say'].startswith(lead) or 'PID' not in got['note'] or page.run(FILES) != files or got['clock'][0] - got['clock'][1] < 3:
            wrong.append((text, got))
    page.run("HIT('真的電腦都這樣嗎'); SETTLE();")
    real = page.run('return OPEN()')
    numbers = page.run('return table.stage.open.numbers')
    check('第2步：打開兩次，SSD還是一份，記憶體兩個行程、編號不一樣、播到的地方也不一樣；另外說得出真的電腦不一定都這樣', not wrong and len(set(numbers)) == 3 and '只會跳回原本的視窗' in real['note'] and '不一定' in real['say'], (wrong, numbers, real))

    wrong = []
    for closed in (0, 1):
        page.run("TO('關掉一個'); guide.step.touch('proc' + value); SETTLE();", closed)
        less = page.run('return OPEN()')
        then = page.run('STEP(2); return OPEN().clock')
        other, gone, kept = 1 - closed, str(numbers[closed]), str(numbers[1 - closed])
        want = [2 if i == closed else 1 if i == other else 0 for i in range(3)]
        if less['life'] != want or gone + '結束了' not in less['say'] or kept + '還在播' not in less['say'] or '已結束' not in less['plates'] or then[other] - less['clock'][other] < 1.9 or then[closed] != less['clock'][closed] or page.run(FILES) != files:
            wrong.append((closed, '關掉', less, then))
        page.run("PRESS('再打開一次'); SETTLE();")
        back = page.run('return OPEN()')
        if back['life'] != [*want[:2], 1] or str(numbers[2]) not in back['say'] or '不是' + gone not in back['say'] or gone + '之後可能再給別的行程用' not in back['note'] or '已結束' not in back['plates']:
            wrong.append((closed, '再打開', back))
    check('第3步：關掉哪一個都一樣，只有那一個結束，另一個秒數繼續走；再打開拿到別的編號，也說了舊的編號之後可能再用', not wrong, wrong)

    wrong, sizes = [], []
    for closed in (0, 1):
        kept, fresh = 1 - closed, 2
        page.run("TO('關掉一個'); guide.step.touch('proc' + value); SETTLE(); PRESS('再打開一次'); SETTLE(); TO('輪流用CPU'); TAPE.length = 0; PRESS('放慢來看'); SETTLE();", closed)
        ask = page.run('return OPEN()')
        tape = page.run('return TAPE')
        turns = [item['on'] for item in tape if item['cpu']]
        order = [one for i, one in enumerate(turns) if not i or turns[i - 1] != one]
        out = [item for item in tape if item['out'] and item['at'] == int(item['at'])]
        sizes.append(len(out))
        if order != [fresh, kept, fresh] or max(item['cpu'] for item in tape) > 1 or any(item['moved'] != [i == item['on'] for i in range(3)] for item in out) or any(item['life'][i] != 1 for item in tape for i in (kept, fresh)):
            wrong.append((closed, '輪流', order, [item for item in out if item['moved'] != [i == item['on'] for i in range(3)]][:3]))
        if ask['spot'][kept] != 'wait' or ask['spot'][fresh] != 'cpu' or ask['reading'] != kept or '還算行程嗎' not in ask['say']:
            wrong.append((closed, '在等檔案', ask))
        for text in ('不算了', '還算'):
            page.run("TO('輪流用CPU'); PRESS('放慢來看'); SETTLE(); PRESS(value); SETTLE();", text)
            alive = page.run('return OPEN()')
            if '它只是在等' not in alive['say'] or ('還是算' in alive['say']) != (text == '不算了') or alive['life'][kept] != 1 or '還在記憶體裡' not in alive['plates']:
                wrong.append((closed, text, alive))
        for text in ('一定能', '不一定'):
            page.run("TO('輪流用CPU'); PRESS('放慢來看'); SETTLE(); PRESS('還算'); SETTLE(); PRESS('檔案讀完以後呢？'); SETTLE();")
            guess = page.run('return OPEN()')
            if guess['reading'] != kept or guess['spot'][kept] != 'wait' or guess['spot'][fresh] != 'cpu' or any('讀好' in plate for plate in guess['plates']) or guess['say'] != '檔案一讀完，%d能馬上用CPU嗎？' % numbers[kept]:
                wrong.append((closed, '還在讀的時候問', guess))
            page.run('TAPE.length = 0; PRESS(value); SETTLE();', text)
            line = page.run('return OPEN()')
            if line['reading'] is not None or line['spot'][kept] != 'ready' or line['line'] != [kept] or line['spot'][fresh] != 'cpu' or line['say'].startswith('對，') != (text == '不一定') or '不一定' not in line['say'] or '檔案讀好了' not in line['plates'] or '排程器（Scheduler）' not in line['note'] or '也可能馬上輪到' not in line['note'] or any(item['on'] != fresh for item in page.run('return TAPE')):
                wrong.append((closed, text, '回去排隊', line))
        page.run("PRESS('它們叫什麼？'); SETTLE();")
        named = page.run('return OPEN()')
        if not {'就緒 Ready', '執行中 Running', '等待 Waiting'} <= set(named['plates']) or '（Waiting）' not in named['note'] or '（Ready）' not in named['note']:
            wrong.append((closed, '名字', named))
    check('第4步：CPU上從頭到尾最多一張號碼牌，只有它的畫面在動，托盤一直留在記憶體（停著的時候量了%s次）；等檔案還算行程，還在讀的時候就先問，讀好了先回去排隊，不是直接上CPU' % '、'.join(map(str, sizes)), not wrong and min(sizes) > 20, wrong)

    wrong = []
    for text, right in (('會馬上停', False), ('還能繼續播', True)):
        page.run("TO('打開看裡面'); guide.step.touch('proc' + table.stage.open.state.who); SETTLE();")
        before = page.run('return OPEN()')
        page.run('PRESS(value); SETTLE();', text)
        after = page.run('return OPEN()')
        if before['cut'] or before['play'] != 5 or before['down'] != 8 or before['shared'] != [6, 7] or not after['cut'] or after['play'] != 6 or after['down'] != 8 or after['shared'] != [7] or ('對，' in after['say']) != right or '網路還沒回來，才會停' not in after['note']:
            wrong.append((text, before, after))
        page.run("PRESS('這叫什麼？'); SETTLE();")
        named = page.run('return OPEN()')
        if '下載和播放' not in named['say'] or '執行緒（Thread）' not in named['say'] or '記憶體一起用' not in named['note'] or '各記各的' not in named['note'] or '當成一個來排，其實排隊等CPU的，通常是執行緒' not in named['note']:
            wrong.append((text, '名字', named))
    check('第5步：下載和播放各做到不同的段，用的是中間同一份影片；網路斷了只有下載停，播放多播一段；也補了排隊的通常是執行緒', not wrong, wrong)

    wrong, off, tried = [], [], 0
    for closed in (0, 1):
        page.run("TO('關掉一個'); guide.step.touch('proc' + value); SETTLE(); PRESS('再打開一次'); SETTLE(); toStep(AT('打開看裡面'), true); SETTLE(); TO('認認看');", closed)
        for right in ('app', 'end' + str(closed), 'down'):
            ask = page.text('#say')
            things = page.run('return table.stage.open.touching()')
            if right not in things or len(things) != 8:
                wrong.append((closed, right, things))
            real = page.run('return OPEN()')
            for thing in [item for item in things if item != right]:
                tried += 1
                page.run('guide.step.touch(value); SETTLE();', thing)
                slot = int(thing[-1]) if thing[-1].isdigit() else None
                fact = {'app': '那是SSD裡的程式' + {'app': '', 'down': '，不是執行緒'}.get(right, '，不是行程'), 'film': '那是資料，給程式拿來用的', 'down': '那是下載的執行緒，它在等網路' if real['cut'] else '', 'play': '那是播放的執行緒，它還在播' if real['play'] in (4, 5, 6) else '', 'share': '那是兩條執行緒一起用的影片' if real['shared'] else ''}.get(thing) or ('那是%d，' % numbers[slot] + {1: '還沒結束的行程', 2: '已經結束的行程'}[real['life'][slot]] if slot is not None else '')
                if page.text('#note') != fact + '。再點一次。' or (slot is not None and thing.startswith('end') != (real['life'][slot] == 2)):
                    off.append((closed, right, thing, fact, page.text('#note')))
                if page.text('#say') != ask or '那是' not in page.text('#note') or '再點一次' not in page.text('#note') or page.run("return Boolean(document.querySelector('#acts .main'))"):
                    wrong.append((closed, right, thing, said(page)))
            page.run('guide.step.touch(value); SETTLE();', right)
            if not page.text('#say').startswith('對，') or not page.run("return Boolean(document.querySelector('#acts .main'))"):
                wrong.append((closed, right, said(page)))
            page.run(MAIN)
        last = page.run("return [guide.step.name, [...document.querySelectorAll('#acts button')].map(node => node.textContent), Boolean(app.done.open)]")
        if last != ['三樣東西', ['從頭再玩', '對照專有名詞', '第1站：誰先執行？'], True]:
            wrong.append((closed, last))
    check('第6步：程式、已經結束的行程、在等資料的執行緒，點對才往下；點錯%d次都說得出點到的是什麼，還可以再點' % tried, not wrong and tried == 42, wrong)
    check('第6步：點錯的時候說的編號、有沒有結束、是程式還是執行緒，都跟桌上那一個一樣（對了%d次）' % tried, not off and tried == 42, off)
    page.run("HIT('對照專有名詞'); SETTLE();")
    terms = page.run('return OPEN()')
    page.run("PRESS('第1站：誰先執行？'); SETTLE();")
    check('最後對得到五個正式名稱，橘色按鈕接第1站', {'程式 Program', '資料 Data', '行程 Process', '執行緒 Thread', '已結束'} <= set(terms['plates']) and page.run('return app.station') == 'cpu', terms)

    page.run("openStation('open'); SETTLE(); toStep(AT('再打開一次'), true); SETTLE();")
    idle = page.run("const one = OPEN().clock[1], from = FAKE; STEP(10); const two = OPEN().clock[1], past = (FAKE - from) / 1000; STEP(80); const three = OPEN().clock[1]; STEP(20); return [two - one - past, three - one, OPEN().clock[1] - three]")
    check('停著看字的時候影片真的還在播，一分鐘沒有按就先停，不會一直耗電', abs(idle[0]) < .2 and 55 < idle[1] < 66 and idle[2] == 0, idle)
    tap(page, 'open', 200)
    check('0+：沒有程式錯誤', page.errors == [], page.errors)
    odd, sides = page.run('return ODD'), []
    page.close()
    for mode in ('no-preference', 'reduce'):
        for closed in (0, 1):
            page = Page(browser, 390, 844, '?station=open', reduced_motion=mode)
            page.run(CLOCK + OPENED)
            page.run("SETTLE(); guide.step.touch('app'); SETTLE(); TO('關掉一個'); guide.step.touch('proc' + value); SETTLE(); PRESS('再打開一次'); SETTLE(); TO('輪流用CPU'); PRESS('放慢來看'); SETTLE(); PRESS('不算了'); SETTLE(); PRESS('檔案讀完以後呢？'); SETTLE();", closed)
            for turn, size in enumerate(((844, 390), (390, 844), None)):
                if size:
                    page.page.set_viewport_size({'width': size[0], 'height': size[1]})
                    page.page.wait_for_timeout(200)
                else:
                    page.run("document.querySelector('#again').click(); SETTLE();")
                page.run('SETTLE();')
                now = page.run("return [OPEN(), [...document.querySelectorAll('#acts button')].map(node => node.textContent)]")
                if now[0]['reading'] != 1 - closed or now[0]['spot'][1 - closed] != 'wait' or '檔案一讀完' not in now[0]['say'] or now[1] != ['一定能', '不一定'] or any('讀好' in plate for plate in now[0]['plates']) or not any('在讀檔案' in plate for plate in now[0]['plates']):
                    sides.append((mode, closed, turn, now))
            page.run("PRESS('不一定'); SETTLE(); document.querySelector('#prev').click(); SETTLE(); toStep(AT('輪流用CPU'), true); SETTLE();")
            last = page.run('return OPEN()')
            if last['line'] != [1 - closed] or last['reading'] is not None or '等待 Waiting' not in last['plates']:
                sides.append((mode, closed, '退回再回來', last))
            odd += page.run('return ODD')
            page.close()
    check('0+停下來的時候，牌子在「等檔案」的那一個真的還在讀；說「檔案讀好了」的時候，它已經去排隊了（走兩條路線、亂點、一般和減少動態、轉方向、重播、退回）', not odd and not sides, (odd[:4], sides))
    page = Page(browser, 1280, 720, '?station=open', reduced_motion='reduce')
    page.run(CLOCK + OPENED)
    page.run("guide.step.touch('app'); STEP(.1); toStep(1); STEP(.1); guide.step.go(); STEP(.1);")
    quiet = page.run("const old = OPEN(); STEP(5); return [old, OPEN()]")
    check('減少動態：影片不會自己一直動，兩個行程播到的地方還是看得出不一樣', quiet[0]['clock'] == quiet[1]['clock'] and quiet[0]['clock'][0] - quiet[0]['clock'][1] > 10, quiet)
    page.close()


def test_open_taps(browser):
    wrong, small, missed, count = [], [], [], 0
    for width, height in [item[:2] for item in SCREENS] + [(640, 360), (667, 331), (568, 320), (360, 640), (412, 915)]:
        page = Page(browser, width, height, '?station=open')
        page.run(CLOCK + OPENED)
        size = '%d×%d' % (width, height)

        def look(where):
            found, sizes = page.run(REACHED)
            if found:
                wrong.append((size, where, found))
            small.extend((size, where, name, box) for name, box in sizes.items() if min(box) < 24)
            return len(sizes)

        def press(name, where):
            spot = page.run("const box = table.stage.open.outline(value).map(app.scene.project); return [box.reduce((sum, p) => sum + p.x, 0) / 4, box.reduce((sum, p) => sum + p.y, 0) / 4];", name)
            before = page.run("return [guide.step.name, document.querySelector('#say').textContent, document.querySelector('#note').textContent].join()")
            page.page.mouse.click(*spot)
            if page.run("return [guide.step.name, document.querySelector('#say').textContent, document.querySelector('#note').textContent].join()") == before:
                missed.append((size, where, name))
            page.run('SETTLE();')
        page.run('SETTLE();')
        count += look('打開播放器')
        press('film', '打開播放器')
        press('app', '打開播放器')
        page.run("TO('再打開一次');")
        count += look('再打開一次')
        press('app', '再打開一次')
        for closed in (0, 1):
            page.run("TO('關掉一個');")
            count += look('關掉一個')
            press('proc%d' % closed, '關掉一個')
            page.run("PRESS('再打開一次'); SETTLE(); TO('打開看裡面');")
            count += look('打開看裡面')
            press('proc%d' % (1 - closed), '打開看裡面')
            page.run("toStep(AT('打開看裡面'), true); SETTLE(); TO('認認看');")
            for turn, right in enumerate(('app', 'end%d' % closed, 'down')):
                where = '認認看第%d題' % (turn + 1)
                count += look(where)
                for name in page.run('return table.stage.open.touching()'):
                    if name != right and not (name == 'proc%d' % (1 - closed)):
                        press(name, where)
                press(right, where)
                if not page.text('#say').startswith('對，'):
                    missed.append((size, where, right, '沒有答對', said(page)))
                page.run(MAIN)
        if page.errors:
            wrong.append((size, page.errors))
        page.close()
    check('0+桌上可以點的東西，19種畫面大小都沒有被名牌或說明卡擋住，角落也不會點到隔壁的（看了%d個）' % count, not wrong and count > 800, wrong)
    check('0+用真的滑鼠點每一樣東西的正中間，都有反應', not missed, missed)
    check('0+可以點的東西，每一種畫面大小的長和寬都至少24像素', not small, small)


def test_open_keys(browser):
    page = Page(browser, 1280, 720, '?station=open')
    page.run(CLOCK + OPENED + "SETTLE(); toStep(AT('打開看裡面')); SETTLE(); PRESS('打開' + table.stage.open.numbers[table.stage.open.state.who]); SETTLE(); PRESS('還能繼續播'); SETTLE(); PRESS('這叫什麼？'); SETTLE(); PRESS('換你認認看'); SETTLE();")
    page.run("window.FOCUS = null; document.addEventListener('focusin', event => { const node = event.target, look = getComputedStyle(node); FOCUS = { text: node.textContent, key: node.classList.contains('key'), opacity: Number(look.opacity), line: look.outlineStyle === 'none' ? 0 : parseFloat(look.outlineWidth) }; });")
    seen, lost = [], []
    for right in ('SSD的播放器', str(page.run('return table.stage.open.numbers[1 - table.stage.open.state.who]')) + '的位置', '下載'):
        page.page.evaluate("document.querySelector('#acts button').focus()")
        for _ in range(60):
            page.page.keyboard.press('Shift+Tab')
            got = page.run('return FOCUS')
            if got['key'] and got['text'] == right:
                break
        else:
            lost.append(right)
            break
        got['top'] = page.run('const box = document.activeElement.getBoundingClientRect(); return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === document.activeElement')
        page.page.keyboard.press('Enter')
        page.run('SETTLE();')
        seen.append((got, page.text('#say')))
        page.run(MAIN)
    check('0+第6步只用鍵盤也答得完：Tab走到桌上的東西會出現名牌，Enter就是點它', not lost and len(seen) == 3 and all(got['top'] and say.startswith('對，') for got, say in seen), (lost, seen))
    check('0+第6步用鍵盤走到桌上的東西，名牌和外框馬上就看得清楚，不用等淡入', len(seen) == 3 and all(got['opacity'] == 1 and got['line'] >= 2 for got, say in seen), seen)
    page.close()


def test_page(browser):
    page = Page(browser, 1280, 720)
    page.run(CLOCK)
    page.run("""window.WORDS = ''; new MutationObserver(() => { const text = document.querySelector('#guide').innerText + document.querySelector('#pins').innerText; if (!window.WORDS && /Page|Frame|FIFO|LRU|頁框|分頁|置換(?!（OPT）)/.test(text)) window.WORDS = guide.step.name; }).observe(document.body, { childList: true, subtree: true, characterData: true });
      window.SHELF = () => table.stage.pages.state; window.GOT = () => { const state = SHELF(), at = Math.floor(state.at + 1e-6); return at ? state.steps[at - 1] : null; };
      openStation('page'); SETTLE();""")
    check('第3站先看到一張照片拆成4份放進SSD，記憶體只有3格', '拆成4份' in said(page) and '3格' in said(page) and page.run('return SHELF().whole === 0 && SHELF().count === 3'), said(page))
    page.run(MAIN)
    hidden = page.run('return SHELF().open')
    page.run("guide.step.touch('home1'); SETTLE();")
    now = page.run('return GOT()')
    check('後面要看的先蓋著；點SSD的第1份就會拿過來，已經在的不用再拿，三格放滿', hidden == 1 and now['frames'] == [1, 2, 3] and now['faults'] == 3 and '3格都滿了' in said(page), (hidden, now, said(page)))
    page.run(MAIN)
    hover = page.run("""const c = document.querySelector('#c'), at = app.scene.anchor('@slot1'), spot = { clientX: at.x, clientY: at.y + 20, bubbles: true }; c.setPointerCapture = () => {};
      c.dispatchEvent(new PointerEvent('pointermove', spot)); STEP(.5); const seen = [c.style.cursor, SHELF().lift[1] > .9]; for (const type of ['pointerdown', 'pointerup']) c.dispatchEvent(new PointerEvent(type, spot)); SETTLE(); return [...seen, GOT().faults, guide.step.name]""")
    check('滑鼠指到記憶體那一格會抬起來、游標變手指，點下去就搬走那一份', hover == ['pointer', True, 4, '搬走誰'], hover)
    wrong = []
    for frame, gone, faults in ((0, 1, 5), (1, 2, 4), (2, 3, 4)):
        cues = page.run("toStep(AT('搬走誰')); SETTLE(); guide.step.touch('slot' + value);" + CUES, frame)
        if cues != ['搬走第%d份' % gone] + (['咦，第1份剛搬走', '再拿一次第1份', '去SSD拿了5次'] if gone == 1 else ['第1份還在', '第1份還在，不用拿', '去SSD拿了4次']):
            wrong.append((gone, cues))
        page.run('SETTLE();')
        words, now = said(page), page.run('return GOT()')
        if now['faults'] != faults or str(faults) + '次' not in words or ('馬上又搬回來' in words) != (gone == 1):
            wrong.append((gone, now, words))
        page.run("toStep(AT('兩種規則'), true); SETTLE(); toStep(AT('搬走誰'), true); SETTLE();")
        if said(page) != words or page.run('return GOT().faults') != faults:
            wrong.append(('返回後變了', gone, said(page)))
    check('三種搬法的結果都對，往下看再回來還是他自己選的', not wrong, wrong)
    rows = "return SHELF().rows.map(row => row.steps[Math.floor(row.at) - 1].faults)"
    wrong = []
    for name, counts, good in (('兩種規則', [5, 4], '最久沒用的'), ('只改最後一個', [4, 5], '最早進來的')):
        for guess in ('最早進來的', '最久沒用的', '一樣多', '直接看答案'):
            page.run("toStep(AT(value[0])); SETTLE(); PRESS(value[1]); for (let i = 0; i < 90 && !document.querySelector('.plate.cue.on'); i++) STEP(.1); STEP(.2);", [name, guess])
            stop = page.run("return [...document.querySelectorAll('.plate.on')].map(node => node.textContent).concat(SHELF().rows.map(row => row.at), guide.dims.length)")
            if stop != ['最早進來的：搬走第1份', '最久沒用的：搬走第2份', 5, 5, 1]:
                wrong.append((name, stop))
            page.run('SETTLE();')
            words = said(page)
            right = words.startswith('猜對了') if guess == good else words.startswith('跟你猜的不一樣') if guess != '直接看答案' else '猜' not in words.split('｜')[0]
            if page.run(rows) != counts or not right:
                wrong.append((name, guess, page.run(rows), words))
    check('同一題換規則是5和4，只改最後一個變成4和5，照他猜的回答', not wrong, wrong)
    page.run("toStep(AT('先看到後面')); SETTLE();")
    wrong = []
    rng = random.Random(5)
    for turn in range(14):
        want = [2, 2, 0, 1] if turn == 0 else [rng.randrange(3) for _ in range(9)]
        page.run("toStep(AT('先看到後面')); SETTLE(); PRESS('開始'); SETTLE(); for (const frame of value) { if (!guide.step.open) break; guide.step.touch('slot' + frame); SETTLE(); }", want)
        while page.run('return guide.step.open'):
            page.run("guide.step.touch('slot0'); SETTLE();")
        faults, words = page.run('return GOT().faults'), said(page)
        if str(faults) + '次' not in words or ('不可能更少' in words) != (faults == 7) or faults < 7:
            wrong.append((want, faults, words))
    check('看得到後面的那題，隨便搬14種，次數都和演算法一樣，拿到7次才說做到了', not wrong, wrong)
    page.run("toStep(AT('先看到後面')); SETTLE(); PRESS('開始'); SETTLE(); for (let i = 0; i < 12 && guide.step.open; i++) { guide.step.touch('slot0'); SETTLE(); } PRESS('看最少的搬法'); SETTLE();")
    check('可以看最少的搬法，剛好7次，也說了真的電腦看不到後面', page.run('return GOT().faults') == 7 and 'OPT' in said(page) and '看不到後面' in said(page), said(page))
    page.run("PRESS('再試一次'); SETTLE(); PRESS('開始'); SETTLE(); for (let i = 0; i < 12 && guide.step.open; i++) { guide.step.touch('slot' + i % 3); SETTLE(); }")
    own = said(page)
    page.run("PRESS('看最少的搬法'); SETTLE(); toStep(guide.index + 1); SETTLE(); document.querySelector('#prev').click(); SETTLE();")
    back = said(page)
    page.run("PRESS('看最少的搬法'); STEP(1); document.querySelector('#to-lab').click(); STEP(.3); document.querySelector('nav [data-station=page]').click(); SETTLE();")
    check('看完示範再往下、再回來，或中途去自由實驗再回來，都還是使用者自己的次數', '一共拿了' in own and back == own and said(page) == own, (own, back, said(page)))
    page.run("toStep(AT('多給一格')); SETTLE();")
    asked = said(page)
    chain = page.run("""PRESS('比較少'); const seen = []; for (let i = 0; i < 400 && guide.busy; i++) { STEP(.05); const plate = [...document.querySelectorAll('.plate.on')].find(node => node.textContent.startsWith('剛搬走')); if (plate && seen.at(-1) !== plate.textContent) seen.push(plate.textContent); } return seen""")
    check('多給一格之後，剛搬走又要用的那五份一個一個指出來', chain == ['剛搬走%d，又要%d' % (page_number, page_number) for page_number in (1, 2, 3, 4, 5)], chain)
    more, words = page.run(rows), said(page)
    page.run("PRESS('換成最久沒用的試試'); SETTLE();")
    check('多給一格先猜再揭曉：3格9次、4格10次；換規則是10次和8次', '先猜' in asked and '10次' not in asked and more == [9, 10] and words.startswith('跟你猜的不一樣') and page.run(rows) == [10, 8], (asked, more, words))
    check('介紹名詞之前，沒有出現Page、Frame、FIFO、LRU、分頁', page.run('return window.WORDS') == '', page.run('return window.WORDS'))
    page.run("document.querySelector('#acts .main').click(); SETTLE(); guide.step.touch('slot0'); SETTLE();")
    ink = page.run('return [SHELF().ink, SHELF().kept, guide.step.name]')
    asked = said(page)
    page.run("PRESS('直接丟掉'); SETTLE();")
    drop = (said(page), page.run('return SHELF().kept'))
    page.run("PRESS('換另一種試試'); SETTLE(); PRESS('先存回SSD'); SETTLE();")
    save = (said(page), page.run('return SHELF().kept'))
    check('自己畫一筆：直接丟掉那一筆會不見，先存回SSD才留得住', ink == [1, 0, '畫一筆'] and '可以直接丟掉嗎' in asked and '不見了' in drop[0] and drop[1] == 0 and '留下來了' in save[0] and save[1] == 1 and '沒改過的' in save[0], (ink, asked, drop, save))
    check('介紹名詞之前都沒有出現專有名詞，畫一筆那步也沒有', page.run('return window.WORDS') == '', page.run('return window.WORDS'))
    page.run(MAIN)
    TOLD = "return document.querySelector('#guide').innerText + [...document.querySelectorAll('.plate.on')].map(node => node.textContent).join()"
    plain = page.run(TOLD)
    check('最後一頁先只講頁面置換、FIFO和LRU，也說了有空格就不用搬', all(word in plain for word in ('Page\u00a0Replacement', 'FIFO', 'LRU', '有空格')) and not any(word in plain for word in ('Frame', 'Dirty', 'Fault', '頁框', '分頁')), plain)
    FOLD = "const node = document.querySelector('#acts [aria-expanded]'); return [node.getAttribute('aria-expanded'), node.querySelectorAll('.icon').length, document.activeElement === node]"
    shut = page.run(FOLD)
    page.run("PRESS('對照專有名詞'); SETTLE();")
    spread = page.run(FOLD)
    check('對照專有名詞有書本和箭頭，展開之後鍵盤還停在同一個按鈕', shut[:2] == ['false', 2] and spread == ['true', 2, True], (shut, spread))
    names = plain.replace('\u00a0', ' ') + page.run(TOLD)
    page.run("PRESS('收起專有名詞'); SETTLE();")
    check('專有名詞可以收起來，回到原本那一頁', page.run(TOLD) == plain, page.run(TOLD))
    check('按了對照專有名詞才出現其他名詞，也說了有空格就誰都不用搬、一頁的大小都一樣', all(word in names for word in ('Page Replacement', 'Page Fault', 'Frame', 'Dirty Page', 'FIFO', 'LRU', '大小都一樣', '誰都不用搬')), names)
    page.run("document.querySelector('#brand').click(); SETTLE();")
    home = page.run('return [app.mode, table.state.mat]')
    page.run("openStation('page'); SETTLE(); toStep(guide.steps.length - 1, true); SETTLE();")
    ways = page.run("return [...document.querySelectorAll('#acts button')].map(node => node.textContent)")
    page.run("HIT('第4站'); SETTLE();")
    check('第3站最後：按左上角回得了首頁、可以自己出題，也接得到第4站', home == ['home', 0] and ways == ['從頭再玩', '對照專有名詞', '自己出題玩', '第4站：影片為什麼轉圈圈？'] and page.run('return app.station') == 'stream', (home, ways, page.run('return app.station')))
    tap(page, 'page', 240)
    check('第3站：沒有程式錯誤', page.errors == [], page.errors)
    page.close()
    cut, took = [], collections.defaultdict(set)
    for width, height in ((800, 500), (760, 500), (850, 480), (932, 430), (1000, 510), (844, 390), (667, 375), (740, 360), (640, 360), (390, 844), (320, 568), (1280, 720)):
        page = Page(browser, width, height, '?station=page')
        page.run(CLOCK + FITS + BRANCH + "SETTLE(); toStep(AT('先看到後面')); SETTLE();")
        for frames in ('000000000000', '210210210210', '121212121212'):
            page.run("guide.step.begin(); SETTLE(); PRESS('開始'); SETTLE(); for (const frame of value) { if (!guide.step.open) break; guide.step.touch('slot' + frame); SETTLE(); }", frames)
            found = page.run('return HUNG()')
            took[width, height].update(re.findall(r'(\d+)次', page.text('#say')))
            if found or page.run('return guide.step.open') or '次' not in page.text('#say'):
                cut.append((width, height, frames, page.text('#say'), found))
        page.close()
    few = {size: sorted(seen) for size, seen in took.items() if not {'7', '9'} <= seen}
    check('第3站「先看到後面」自己選完，12種畫面大小的名牌都完整看得到，沒有被切掉或藏起來', not cut and not few, (cut, few))


DESK = """window.TANK = () => table.stage.stream.state; window.PLATE = () => [...document.querySelectorAll('.plate.on:not(.aside)')].map(node => node.textContent);
  window.CARDS7 = () => { const s = TANK(), last = s.ops[Math.max(0, Math.ceil(s.at) - 1)]; return last ? last.cards : null; };
  window.TOKENS = () => table.stage.stream.vital.filter(node => node.isGroup && node.visible && node.scale.x > .9).length;
  /* 一直播到停，把key()每次變成什麼記下來。不到0.1秒的只是量的時間差，不算 */
  window.FOLLOW = key => { const list = []; for (let i = 0; i < 1800 && guide.busy; i++) { T1(); const now = key(); if (!list.length || list.at(-1)[0] !== now) list.push([now, 0]); list.at(-1)[1]++; } SETTLE(); return list.filter(item => item[1] > 3).map(item => item[0]).filter((item, i, all) => item !== all[i - 1]); };"""


def test_turn(browser):
    FILL = "openStation('stream'); SETTLE(); toStep(AT('換你來等')); SETTLE(); for (const text of ['播放一段', '播放一段', '下載一段', '下載一段', '下載一段', '下載一段']) { HIT(text); SETTLE(); }"
    LAST = "HIT('下載一段');"
    LEAK = r'等|不能|蓋|只能|錯|不見'
    names = "return [...document.querySelectorAll('#acts button')].map(node => node.textContent)"
    TWINS = """const box = document.querySelector('#twins'); if (box.hidden) return null; const card = document.querySelector('#guide').getBoundingClientRect(); return [...box.querySelectorAll('figure')].map(node => { const b = node.getBoundingClientRect(), drawn = [...node.querySelectorAll('canvas')].map(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const seen = new Set(); for (let i = 0; i < d.length; i += 400) seen.add(d[i] >> 5 | (d[i + 1] >> 5) << 3 | (d[i + 2] >> 5) << 6); return seen.size; });
      return [node.innerText.replace(/\\s+/g, ' ').trim(), drawn, node.querySelectorAll('u').length, b.left >= card.left && b.right <= card.right && b.bottom <= card.bottom && b.top >= card.top && b.width > 60]; })"""
    leaks, wrong, shape = [], [], []
    for width, height, quiet in ((1280, 720, False), (375, 667, False), (320, 568, False), (844, 390, False), (1280, 720, True)):
        size = '%d×%d%s' % (width, height, '，減少動態' if quiet else '')
        page = Page(browser, width, height, **({'reduced_motion': 'reduce'} if quiet else {}))
        page.run(CLOCK + TRUTH + DESK + REACH)
        page.run(FILL)
        seen = page.run(LAST + """const words = new Set(), hot = new Set(); const look = () => { for (const node of document.querySelectorAll('.plate.on')) { words.add(node.textContent); if (node.classList.contains('hot')) hot.add(node.textContent); } words.add(document.querySelector('#say').textContent); words.add(document.querySelector('#note').textContent); for (const node of document.querySelectorAll('#acts button')) words.add(node.textContent); };
          for (let i = 0; i < 600 && guide.step.name === '換你來等'; i++) { T1(); look(); } SETTLE(); look(); return [[...words], [...hot], guide.step.name, document.querySelector('#say').textContent, [...document.querySelectorAll('#acts button')].map(node => node.textContent)]""")
        said_ = [text for text in seen[0] if re.search(LEAK, text) and text != '不行，先等']
        if said_ or seen[1] or seen[2] != '不等會怎樣' or seen[4] != ['可以，搬走', '不行，先等', '先跳過']:
            leaks.append((size, said_, seen[1:]))
        desk = page.run('return [TANK().ops.length, TANK().at, GEO().cells.join(), GEO().gate.join()]')
        page.run("HIT('不行，先等'); SETTLE();")
        good = [page.text('#say'), page.run(names), page.run(TWINS), page.run('return [TANK().ops.length, TANK().at, GEO().cells.join(), GEO().gate.join()]')]
        page.run("HIT('播放一段'); SETTLE();")
        after = [page.text('#say'), page.run(names), page.run('return GEO().cells.join()'), page.run("return document.querySelector('#twins').hidden")]
        if good[0] != '對，要等。第4段還沒播，要留著' or good[1] != ['播放一段', '搬走會怎樣？'] or good[3] != desk or '空了，播放要等。滿了，下載要等' != after[0] or after[1] != ['再玩一次', '搬走會怎樣？', '真的下載一次看看'] or after[2] != '7,5,6' or not after[3]:
            wrong.append((size, '選等', good, after))
        if not good[2] or len(good[2]) != 2 or [item[2] for item in good[2]] != [0, 1] or not all(item[3] and min(item[1]) > 3 for item in good[2]) or 'SSD還有一份' not in good[2][0][0] or '不會再下載' not in good[2][1][0]:
            shape.append((size, good[2]))
        page.run("HIT('搬走會怎樣'); SETTLE();")
        extra = [page.text('#say'), page.run(names)]
        page.run("HIT('回到剛才'); SETTLE(); for (let i = 0; i < 45; i++) T1(); SETTLE();")
        home = [page.text('#say'), page.run('return GEO().cells.join()'), page.run(names)]
        if '還沒播的第4段不見了，播成7、5、6' != extra[0] or home != ['空了，播放要等。滿了，下載要等', '7,5,6', ['再玩一次', '真的下載一次看看']]:
            wrong.append((size, '選等以後自己看', extra, home))
        page.run(FILL + LAST + 'SETTLE();')
        page.run("HIT('可以，搬走'); SETTLE();")
        bad = [page.text('#say'), page.run(names), page.run(TWINS), page.run("return document.querySelector('#again').hidden")]
        replay = page.run("document.querySelector('#again').click(); for (let i = 0; i < 40; i++) T1(); SETTLE(); return document.querySelector('#say').textContent") if not quiet else bad[0]
        page.run("HIT('回到剛才，改成等'); SETTLE(); for (let i = 0; i < 45; i++) T1(); SETTLE();")
        resume = [page.text('#say'), page.run('return [TANK().ops.length, TANK().at, GEO().cells.join(), GEO().gate.join()]'), page.run(names)]
        page.run("HIT('播放一段'); SETTLE();")
        done = [page.text('#say'), page.run('return GEO().cells.join()')]
        if bad[0] != '還沒播的第4段不見了，播成7、5、6' or bad[1] != ['回到剛才，改成等'] or not bad[2] or replay != bad[0] or resume[1] != desk or done != ['空了，播放要等。滿了，下載要等', '7,5,6']:
            wrong.append((size, '選搬走', bad, replay, resume, desk, done))
        page.run("app.done.page = true; toStep(guide.index - 1, true); SETTLE();")
        step2 = [page.run('return guide.step.name'), page.run(names), page.run('return GEO().cells.join()')]
        page.run("HIT('那要怎麼辦'); SETTLE();")
        asked = [page.text('#say'), page.run(names), page.run('return GEO().cells.join()')]
        if step2 != ['換你來等', ['再玩一次', '那要怎麼辦？'], '4,5,6'] or asked != ['第3站滿了能搬走一個，這次呢？', ['可以，搬走', '不行，先等', '先跳過'], '4,5,6']:
            wrong.append((size, '往回再往前', step2, asked))
        page.run("app.done.page = false; toStep(AT('換你來等'), true); SETTLE(); guide.step.begin(); SETTLE(); HIT('先跳過'); SETTLE();")
        skipped = [page.text('#say'), page.run('return [GEO().cells.join(), GEO().fly.join()]')]
        page.run("HIT('不行，先等'); SETTLE(); HIT('播放一段'); SETTLE();")
        if skipped != ['位子都滿了，搬走第1段可以嗎？', ['1,2,3', '4']] or page.text('#say') != '空了，播放要等。滿了，下載要等':
            wrong.append((size, '跳過第2步', skipped, page.text('#say')))
        if page.errors:
            wrong.append((size, page.errors))
        page.close()
    check('第一次放滿到問題出現，名牌、標題、按鈕和顏色都沒有先說要等（3種手機、桌機和減少動態）', not leaks, leaks)
    check('滿了怎麼辦：選等、選搬走、想看再看、往回再往前、直接跳過，都走得通，也不用再放滿一次', not wrong, wrong)
    check('說明照片和影片差在哪裡的圖：照片有兩份、影片只有一份，圖都畫得出來，沒有超出畫面', not shape, shape)
    page = Page(browser, 1280, 720)
    page.run(CLOCK + TRUTH + DESK + REACH)
    quick = page.run(FILL + LAST + """SETTLE(); for (let i = 0; i < 4; i++) { const node = [...document.querySelectorAll('#acts button')].find(item => item.textContent === '可以，搬走'); if (node) { node.click(); node.click(); } T1(); } for (const node of document.querySelectorAll('#acts button')) node.click(); SETTLE(); goHome(); STEP(1.5); const left = document.querySelector('#twins').hidden; openStation('stream'); SETTLE(); return [left, guide.step.name, document.querySelector('#say').textContent]""")
    check('連按、做到一半回首頁再回來，不會卡住，圖也收掉了', quick[0] is True and quick[2] and page.errors == [], (quick, page.errors))
    page.close()


def tray_after(presses, slots=3, total=10):
    tray, write, read, got, shown, thirsty, blocked = [None] * slots, 0, 0, 0, 0, False, False

    def act(op):
        nonlocal write, read, got, shown, thirsty, blocked
        full = tray.count(None) == 0
        if op == 'get':
            thirsty = tray.count(None) == slots and got < total
            if tray[read] is not None:
                shown, tray[read] = tray[read], None
                read = (read + 1) % slots
        elif got < total:
            blocked = full
            if not full:
                got += 1
                tray[write] = got
                write = (write + 1) % slots
    for op in presses:
        act(op)
        if thirsty and any(tray):
            act('get')
        elif blocked and None in tray:
            act('put')
    return {'cells': tray, 'shown': shown, 'next': got + 1 if got < total else None, 'thirsty': thirsty, 'blocked': blocked}


def test_routes(browser):
    D, P = '下載一段', '播放一段'
    ROUTES = {
        '一開始連按下載': [D] * 3,
        '先播到空，再用下載叫醒播放，再放滿': [P, P, D, D, D, D, D],
        '下載和播放輪流按，再放滿': [D, P, D, P, D, D, D],
        '格子繞回來用過一圈才放滿': [D, P] * 3 + [D, D, D],
        '快播完了才第一次放滿': [D, P] * 5 + [D, D, D],
        '最後一段才讓它放滿，後面沒有東西要進來': [D, P] * 6 + [D, D],
        '從頭到尾沒有放滿，直接播完': [D, P] * 8 + [P],
        '播到空兩次才播完': [P, P, D, P, D] + [D, P] * 5 + [P, D],
    }
    WATCHED = """window.ASKED = 0; window.ODD = new Set(); let old = ''; const step0 = T1; window.T1 = () => { step0(); const title = document.querySelector('#say').textContent, text = document.querySelector('#guide').innerText + ' ' + PLATE().join(' ');
      if (title !== old) { if (/搬走第\\d+段可以嗎|這次呢？/.test(title)) ASKED++; old = title; }
      for (const [, n] of text.matchAll(/第(\\d+)段/g)) if (+n > 10 || +n < 1) ODD.add(text);
      const g = GEO(), list = g.cells.filter(Boolean); if (new Set(list).size !== list.length) ODD.add('格子裡有兩個一樣的：' + g.cells); if (!guide.step.showing && g.begun && list.some(n => n < g.film)) ODD.add('播過的還在格子裡：播第' + g.film + '段，格子裡是' + g.cells); };
      const all = () => { for (let i = 0; i < 1500 && (guide.busy || guide.tweens.length || app.scene.moving); i++) T1(); for (let i = 0; i < 8; i++) T1(); }; window.SETTLE = all;"""
    NOW_ = "const g = GEO(), T = app.scene.debug.THREE, box = node => new T.Box3().setFromObject(node), bricks = table.stage.stream.vital.slice(12, 56).filter(node => node.visible).map(box), long = Math.max(0, ...bricks.map(b => Math.max(app.scene.project(b.max.clone()).x, app.scene.project(new T.Vector3(b.max.x, b.min.y, b.max.z)).x))); return { row: Math.round(long), wide: innerWidth, blocks: bricks.length, cells: g.cells, film: g.begun ? g.film : 0, spin: g.spin, say: document.querySelector('#say').textContent, note: document.querySelector('#note').textContent, step: guide.step.name, plates: PLATE(), buttons: [...document.querySelectorAll('#acts button')].map(node => node.textContent + (node.disabled ? '（關）' : '')) }"
    wrong, asked, late = [], [], []
    for width, height, quiet in ((1280, 720, False), (375, 667, False), (1280, 720, True)):
        size = '%d×%d%s' % (width, height, '，減少動態' if quiet else '')
        page = Page(browser, width, height, **({'reduced_motion': 'reduce'} if quiet else {}))
        page.run(CLOCK + TRUTH + DESK + REACH + WATCHED + "openStation('stream'); SETTLE();")

        def same(name, count, presses):
            now, want = page.run(NOW_), tray_after(presses)
            if now['cells'] != want['cells'] or now['film'] != want['shown'] or now['spin'] != want['thirsty'] or now['row'] > now['wide'] or not now['blocks']:
                wrong.append((size, name, count, now, want))
            return now, want
        for name, route in ROUTES.items():
            page.run("ASKED = 0; ODD.clear(); toStep(AT('換你來等'), true); SETTLE(); guide.step.begin(); SETTLE();")
            presses, count = ['put', 'get', 'put'], 0
            for count, text in enumerate(route):
                if not any(item == text for item in page.run(NOW_)['buttons']):
                    wrong.append((size, name, count, '按不到' + text, page.run(NOW_)))
                    break
                page.run("const press = () => { for (const node of document.querySelectorAll('#acts button')) if (node.isConnected && node.textContent.includes(value)) node.click(); }, busy = () => guide.busy; HIT(value); if (busy()) press(); T1(); T1(); if (busy()) press(); SETTLE();", text)
                presses.append('put' if text == D else 'get')
                now, want = same(name, count, presses)
            full = tray_after(presses)['blocked']
            if full:
                n, last = min(item for item in want['cells'] if item), want['next']
                if now['step'] != '不等會怎樣' or now['say'] != '位子都滿了，搬走第%d段可以嗎？' % n or '第%d段下載好了，停在外面' % last not in now['note'] or n <= now['film'] or page.run('return ASKED') != 1:
                    asked.append((size, name, now, page.run('return ASKED')))
                page.run("HIT('可以，搬走'); SETTLE();")
                shown = page.run('return document.querySelector("#say").textContent')
                order = '、'.join(str(item) for item in [last] + [k for k in range(n + 1, last)])
                if shown != '還沒播的第%d段不見了，播成%s' % (n, order):
                    asked.append((size, name, shown, n, order))
                page.run("HIT('回到剛才，改成等'); SETTLE(); for (let i = 0; i < 45; i++) T1(); SETTLE();")
                same(name, '看完搬走再回來', presses)
                for text in (P, D, P, P, P, P, P, D):
                    if text not in page.run(NOW_)['buttons']:
                        continue
                    page.run("HIT(value); SETTLE();", text)
                    presses.append('put' if text == D else 'get')
                    same(name, '接著玩' + text, presses)
                if page.run('return ASKED') != 1:
                    asked.append((size, name, '問了%d次' % page.run('return ASKED')))
            else:
                if '換個情況：3個位子都滿了' not in now['buttons'] or page.run('return ASKED') or now['step'] != '換你來等':
                    late.append((size, name, now))
                page.run("HIT('換個情況'); SETTLE();")
                other = page.run(NOW_)
                if other['cells'] != [1, 2, 3] or other['film'] or not other['note'].startswith('換個情況：影片還沒開始播，3個位子就放滿了') or page.run('return ASKED') != 1:
                    late.append((size, name, other))
            if page.run('return [...ODD]'):
                wrong.append((size, name, page.run('return [...ODD]')))
        page.run("ODD.clear(); toStep(AT('換你來等'), true); SETTLE(); guide.step.begin(); SETTLE(); for (const text of value) { HIT(text); SETTLE(); }", ROUTES['格子繞回來用過一圈才放滿'])
        want = page.run(NOW_)
        page.run("toStep(guide.index - 1, true); SETTLE(); HIT('那要怎麼辦'); SETTLE();")
        again = page.run(NOW_)
        page.run("openStation('page'); SETTLE(); openStation('stream'); SETTLE(); toStep(AT('換你來等'), true); SETTLE();")
        back = page.run(NOW_)
        page.run("if ([...document.querySelectorAll('#acts button')].some(node => node.textContent.includes('那要怎麼辦'))) { HIT('那要怎麼辦'); SETTLE(); }")
        home = page.run(NOW_)
        if any(item['cells'] != want['cells'] or item['say'] != want['say'] for item in (again, home)) or back['cells'] != want['cells'] or page.run('return [...ODD]'):
            asked.append((size, '往回和離開再回來', want, again, back, home, page.run('return [...ODD]')))
        if page.errors:
            wrong.append((size, page.errors))
        page.close()
    check('第4站自己按的時候，%d種按法每一步的格子、播到哪裡、有沒有轉圈都跟自己算的一樣，連點也只算一下，沒有第11段、沒有播過又跑回來的' % len(ROUTES), not wrong, wrong)
    check('不管什麼時候第一次放滿，問的都是桌上最早、還沒播的那一段，只問一次。看完搬走、往回再往前、離開再回來都對得上', not asked, asked)
    check('從來沒有放滿的人：結果留在桌上，旁邊有按鈕可以看「3個位子都滿了」，按了才換，而且會說換了情況', not late, late)


def test_waiting(browser):
    LOOK_ = """const s = table.stage.stream, st = s.state, kids = s.group.children, plane = (w, h) => kids.filter(node => node.isMesh && node.geometry.type === 'PlaneGeometry' && Math.abs(node.geometry.parameters.width - w) < 1e-6 && Math.abs(node.geometry.parameters.height - h) < 1e-6);
      const sash = plane(6, 1.3)[0], todo = plane(4.1, 2.5)[0], bars = s.vital.slice(12, 56).filter(node => node.visible && node.scale.y < node.scale.z * .7), V = app.scene.debug.THREE.Vector3, box = node => { const b = new app.scene.debug.THREE.Box3().setFromObject(node); return [b.min.x, b.max.x, b.min.z]; };
      const list = bars.map(box), gaps = list.slice(1).map((b, i) => (Math.abs(b[2] - list[i][2]) < .01 ? b[0] - list[i][1] : 0));
      return { bars: bars.length, gap: gaps.length ? Math.max(...gaps.map(Math.abs)) : 0, says: sash.visible ? sash.userData.seconds : 0, todo: todo.visible && todo.material.opacity > .5, at: st.at };"""
    off, cut, sides = [], [], []
    for width, height, zoom in SCREENS + [(2560, 1440, 1), (3440, 1440, 1), (3840, 2160, 1)]:
        page = Page(browser, width, height, '?dpr=.3', device_scale_factor=1)
        page.run(CLOCK + TRUTH + DESK + REACH)
        page.run("openStation('stream'); toStep(AT('什麼時候播')); SETTLE(); if (guide.step.going) guide.step.begin(); SETTLE();")
        size = sized(width, height, zoom)
        ends = "const card = document.querySelector('#guide').getBoundingClientRect(); return [0, TANK().net.length ? 15 : 0].map(i => app.scene.anchor('@link' + i)).concat([app.scene.anchor('@sec0')]).map(p => [Math.round(p.x), Math.round(p.y), Math.round(card.top)])"
        spots = page.run(ends)
        half = (spots[1][0] - spots[0][0]) / (15 if width > height * .9 or height < 520 else 7) / 2 if spots[1][0] > spots[0][0] else 0
        if any(p[0] - half < 0 or p[0] + half > width or p[1] > p[2] for p in spots):
            sides.append((size, spots, half))
        if (width, height) not in ((1280, 720), (375, 667), (844, 390)):
            page.close()
            continue
        saved = [1, 2, 2, 3, 3, 3]
        begin = page.run(LOOK_)
        if begin['bars'] or begin['says'] or not begin['todo']:
            off.append((size, '還沒開始', begin))
        for second in range(1, 7):
            page.run("HIT('等1秒');")
            half_way = page.run("for (let i = 0; i < 300 && TANK().at < value - 1 + .3; i++) T1();" + LOOK_, second)
            page.run('SETTLE();')
            now, told = page.run(LOOK_), said(page)
            if now['bars'] != second or now['says'] != second or now['gap'] > .02 or '過了%d秒，存了%d段' % (second, saved[second - 1]) not in told:
                off.append((size, second, now, told))
            loading = second in (1, 2, 4)
            if half_way['todo'] == loading or not now['todo']:
                cut.append((size, second, half_way, now))
        page.run("HIT('現在開始播'); SETTLE();")
        end = page.run(LOOK_)
        if end['bars'] != 6 or end['says'] != 6:
            off.append((size, '播完', end))
        page.run("HIT('再試一次'); SETTLE(); HIT('改成時間自己走'); STEP(2);")
        live = page.run("return [document.querySelector('#hurry').hidden, document.querySelector('#again').textContent, document.querySelector('#say').textContent, [...document.querySelectorAll('#acts button')].map(node => node.textContent)]")
        back = page.run("HIT('重來，一秒一秒等'); STEP(4); const out = [TANK().at, guide.busy, guide.step.going, [...document.querySelectorAll('#acts button')].map(node => node.textContent)]; HIT('改成時間自己走'); STEP(2); return out")
        if back != [0, False, False, ['先等1秒', '改成時間自己走']]:
            off.append((size, '改成一秒一秒以後桌上還在走', back))
        page.run("HIT('現在開始播'); STEP(1);")
        play = page.run("return [document.querySelector('#hurry').hidden, guide.busy]")
        if live != [True, '暫停', '注意還存著幾段，決定什麼時候開始播', ['現在開始播', '重來，一秒一秒等']] or play != [False, True]:
            off.append((size, '時間自己走', live, play))
        if page.errors:
            off.append((size, page.errors))
        page.close()
    check('第5步：開始播以前的等待連成一條，寫「先等幾秒」，跟存了幾段分開說。時間自己走的時候不放跳過動畫，開始播才有', not off, off)
    check('下載那邊的卡片：斷線、沒位子的時候寫「還沒下載」，下載到一半就不寫', not cut, cut)
    check('時間尺的兩邊在17種畫面大小（到3840×2160）都沒有被切掉，也沒有被說明卡蓋住', not sides, sides)


def test_stream(browser):
    page = Page(browser, 1280, 720)
    page.run(CLOCK + TRUTH + DESK)
    page.run("""window.WORDS = '';
      new MutationObserver(() => { const text = document.querySelector('#guide').innerText + document.querySelector('#pins').innerText; if (!window.WORDS && /Semaphore|Mutex|Buffer|緩衝|生產者|消費者|執行緒|同步/i.test(text)) window.WORDS = guide.step.name + text; }).observe(document.body, { childList: true, subtree: true, characterData: true });
      openStation('stream'); SETTLE();""")
    screen = page.run("const { G } = app.scene.debug; let name = ''; G.Screen.traverse(part => { if (part.isMesh) name = part.material.customProgramCacheKey(); }); return name")
    check('第4站從電腦螢幕上的影片開始，先問再給答案', page.run('return app.camera') == 'screen' and screen == 'playerd' and '在做什麼' in said(page) and page.run("return document.querySelectorAll('#acts .choice').length") == 2, (screen, said(page)))
    page.run("HIT('壞掉了'); SETTLE();")
    check('揭曉只說它在等第3段，這一段還沒下載好，不會一次把下載、播放、位子全部講完', '這支影片沒有壞' in said(page) and '等第3段' in said(page) and '猜對' not in said(page) and page.run('return PLATE()') == ['第3段還在下載', '轉圈圈，等第3段'] and not any(word in said(page) for word in ('位子', '暫存')), (said(page), page.run('return PLATE()')))
    check('離開開場之後，螢幕換回原本的工作進度', page.run("const { G } = app.scene.debug; let name = ''; G.Screen.traverse(part => { if (part.isMesh) name = part.material.customProgramCacheKey(); }); return name") != 'playerd')
    meet = page.run("document.querySelector('#acts .main').click(); return FOLLOW(() => PLATE().join('、'))")
    check('第2步跟著同一段影片走一遍，走到哪裡才認識哪一樣：下載負責放進去、暫存區先放著、播放負責拿出來', meet == ['', '下載：負責放進去', '下載：負責放進去、暫存區：先放在這裡', '下載：負責放進去、播放：負責拿出來、暫存區：先放在這裡'] and '中間只有3個位子' in said(page), (meet, said(page)))

    log, stale = [], []
    for text in ('播放一段', '播放一段', '下載一段', '下載一段', '下載一段', '下載一段', '下載一段', '不行，先等', '播放一段'):
        page.run('HIT(value); STEP(.2);', text)
        stale.append([said(page), page.run('const g = GEO(); return [g.spin, g.count]')])
        page.run('SETTLE();')
        log.append([page.text('#say'), page.run("return [...document.querySelectorAll('#acts .choice')].map(node => node.disabled)"), page.run('return TANK().ops.slice(-1)[0].tray')])
    check('親手讓影片轉圈圈：播到空了，播放按不下去，只能等下載', '轉圈圈了' in log[1][0] and log[1][1] == [False, True] and log[1][2] == [None, None, None], log[1])
    check('下載放進一段，在等的播放自己接著播', '換成把3個位子都放滿' in log[2][0] and page.run('return TANK().ops.filter(step => step.auto).length') == 2, log[2])
    check('親手把3個位子放滿：第7段停在外面，馬上問他能不能搬走一個，不先說答案', log[6][0] == '位子都滿了，搬走第4段可以嗎？' and page.run('return guide.step.name') == '不等會怎樣' and all(log[6][2]), log[6])
    check('播放拿走一段，在等的下載自己接著放，兩個任務都完成', '空了，播放要等。滿了，下載要等' in log[8][0], log[8])
    check('按下去之後，會變成錯的那句就換掉：開始等的時候寫看看對方會不會自己動，不會還寫只能等', stale[2][0].startswith('看看播放會不會自己動') and stale[8][0].startswith('看看下載會不會自己動') and not any('只能等' in item[0] for item in stale), stale)
    check('格子裡是7、5、6的時候，說清楚第4段拿去播了，位子才讓給第7段，格子繞回來用、播放還是照號碼走，「下一個播」也指著第5段', log[8][2] == [7, 5, 6] and '第4段拿去播了，不用再留，位子才讓給第7段。格子繞回來用，還是照號碼播，下一個是第5段' in said(page) and page.run('return GEO().aimed') and '下一個播' in page.run('return PLATE()'), (log[8], said(page), page.run('return PLATE()')))
    calm = page.run("return [...document.querySelectorAll('.plate.on.hot')].map(node => node.textContent)")
    page.run("HIT('搬走會怎樣'); SETTLE();")
    check('播完以後那一排還看得出來是錯的：橘色名牌寫順序錯了。沒做錯的7、5、6是對的，沒有橘色名牌', page.run("return [...document.querySelectorAll('.plate.on.hot')].map(node => node.textContent)") == ['順序錯了'] and calm == [], (page.run('return PLATE()'), calm))
    page.run(MAIN)
    page.run("for (let i = 0; i < 40; i++) T1();")
    again = page.run('''const all = [], tray = () => TANK().ops.slice(-1)[0], note = () => all.push(document.querySelector('#guide').innerText + document.querySelector('#pins').innerText);
      guide.step.begin(); for (let i = 0; i < 8; i++) for (const text of ['播放', '下載']) { HIT(text); STEP(.3); note(); SETTLE(); note(); }
      const late = [document.querySelector('#say').textContent, [...document.querySelectorAll('#acts button')].map(node => node.textContent + (node.disabled ? '（關）' : ''))];
      for (let i = 0; i < 3 && [...document.querySelectorAll('#acts button')].some(node => node.textContent === '播放一段' && !node.disabled); i++) { HIT('播放'); STEP(.3); note(); SETTLE(); note(); }
      return [late, tray().shown, tray().ended, PLATE().join('、'), document.querySelector('#say').textContent, [...document.querySelectorAll('#acts button')].map(node => node.textContent), all.filter(text => /第11段|等第1[1-9]/.test(text)).length, all.length]''')
    check('照發現問題的按法：播放和下載輪流8次，再連續播完，從頭到尾沒有出現第11段', again[6] == 0 and again[1] == 10 and again[2] is True and again[7] > 32, again)
    check('10段都播完了，畫面寫「播完了」，不說在等，也不再要求下載', '播完了' in again[3] and '等第' not in again[3] and '10段都播完了' in again[4] and '下載一段' not in again[5] and '再來一次' in again[5], again)
    check('都下載好了但是還沒播完，會說還剩幾段，下載不能再按', re.search(r'10段都下載好了', again[0][0]) and '下載一段' not in again[0][1] and '播放一段' in again[0][1], again[0])
    back = page.run('''HIT('再來一次'); SETTLE(); const out = [TANK().ops.length, document.querySelector('#say').textContent]; toStep(AT('換你來等'), true); SETTLE(); guide.step.begin(); SETTLE(); for (const text of ['下載', '下載', '下載', '不行，先等', '播放']) { HIT(text); SETTLE(); } out.push(document.querySelector('#say').textContent, guide.step.seen.full); for (const text of ['播放', '播放', '播放', '播放', '下載']) { HIT(text); SETTLE(); } out.push(document.querySelector('#say').textContent); return out''')
    check('先放滿、再讓影片轉圈圈也可以，不用照順序', back[0] == 3 and back[1] == '先讓影片轉圈圈' and back[3] is True and '先讓影片轉圈圈' in back[2] and '空了，播放要等' in back[4], back)
    hints = page.run('''guide.step.begin(); const out = [document.querySelector('#note').textContent]; HIT('下載'); SETTLE(); for (let i = 0; i < 6; i++) { HIT(i % 2 ? '下載' : '播放'); SETTLE(); out.push(document.querySelector('#note').textContent); if (i % 2) { HIT('播放'); SETTLE(); HIT('下載'); SETTLE(); } } return [...new Set(out.map(text => text.replace(/\\d/g, 'N')))]''')
    check('一直往反方向按，提示會慢慢多一點，不會一開始就講答案', len(hints) == 3 and '影片就還有得播' in hints[1] and '一直按「播放一段」' in hints[2], hints)
    keep = page.run('''guide.step.begin(); for (const text of ['下載', '下載', '下載', '播放']) { HIT(text); SETTLE(); } while (!TANK().ops.slice(-1)[0].loaded) { HIT('播放'); SETTLE(); HIT('下載'); SETTLE(); } HIT('再來一次'); SETTLE(); return [guide.step.seen.full, guide.step.seen.empty]''')
    check('做到一半影片就播完了，重來一次不用把做過的再做一遍', keep == [True, False], keep)
    page.run("toStep(AT('換你來等'), true); SETTLE(); guide.step.begin(); SETTLE(); HIT('先跳過'); SETTLE();")
    check('第3步先看到三格都滿了、第4段停在外面，還沒有人放進去', page.run('const g = GEO(); return [g.cells.join(), g.fly.join(), g.gate.join()]') == ['1,2,3', '4', '4'] and '第4段下載好了，停在外面' in said(page), (page.run('return GEO()'), said(page)))
    covered = page.run("HIT('可以，搬走'); const seen = []; for (let i = 0; i < 400 && guide.busy; i++) { T1(); if (TANK().at >= 3.98 && TANK().at < 4.02) seen.push([PLATE().join('、'), GEO().cells.join(), document.querySelector('#say').textContent]); } SETTLE(); return [seen.length / 30, ...seen.slice(20, 21)]")
    check('蓋掉的那一刻停住2秒以上：格子裡是4、2、3，舊的第1段露出來，寫著被蓋掉了', covered[0] > 2 and '第1段被蓋掉了' in covered[1][0] and covered[1][1] == '4,2,3', covered)
    check('真的搬走：還沒播的第1段不見了，播出來是4、2、3，也說這是故意做錯的示範', '還沒播的第1段不見了，播成4、2、3' in said(page) and '故意做錯' in said(page) and '要看之後還用不用、拿掉還找不找得回來' in said(page) and page.run('return TANK().ops.slice(4).map(step => step.play)') == [4, 2, 3], said(page))
    page.run("toStep(AT('按下去就播')); SETTLE();")
    rule = said(page)
    page.run("HIT('按下去就播'); SETTLE();")
    asked = [said(page), page.run('return GEO()'), page.run("return [...document.querySelectorAll('#acts button')].map(node => node.textContent)")]
    check('第一次斷線停下來問影片會不會馬上停，這時候看得到還存著第2段', '影片會馬上停嗎' in asked[0] and asked[1]['cut'] and asked[1]['cells'] == [None, 2, None] and asked[2] == ['會', '不會'], asked)
    waits = page.run("HIT('不會'); const seen = []; for (let i = 0; i < 1200 && guide.busy; i++) { T1(); const g = GEO(), text = document.querySelector('#say').textContent; if (seen.length === 0 || seen.at(-1)[0] !== text) seen.push([text, g.spin, g.count, 0]); seen.at(-1)[3] += 1 / 30; } SETTLE(); return seen")
    check('第一次轉圈的時候，說存的播完了、第3段還在下載、下一秒才能播，每一句都停夠久', [row[0] for row in waits[:4]] == ['猜對了，還有第2段可以播', '存的播完了，第3段還在下載', '這一秒下載好，下一秒才能播', '後面還會不會轉圈？'] and all(row[3] > len(row[0]) / 7 for row in waits[:4]), waits)
    check('規則一開始只講：一秒算一步、1秒播1段、1秒下載1段、影片10段。這一秒下載好的下一秒才能播，等到用到的時候才講', all(word in rule for word in ('一秒算一步', '影片一共10段', '1秒播1段', '1秒下載1段')) and '下一秒' not in rule and '這一秒下載好，下一秒才能播' in waits[2][0], (rule, waits[2]))
    check('按下去就播：轉圈2次、等3秒、第14秒播完', '途中轉圈2次，等了3秒' in said(page) and '第14秒播完' in said(page) and '第一次等1秒，第二次等2秒' in said(page), said(page))
    tip = page.run('''const out = []; for (const second of [3, 10, 11]) { guide.step.hover('sec' + second); app.scene.wake(); STEP(.2); out.push([...document.querySelectorAll('.plate.read.on')].map(node => node.textContent).join()); } guide.step.hover(null); STEP(.2);
      const key = document.querySelector('.plate.tip'); key.focus(); const send = name => key.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })); const keyed = []; for (let i = 0; i < 12; i++) { send('ArrowRight'); STEP(1); keyed.push(document.querySelector('#say').textContent + '，' + document.querySelector('#note').textContent.slice(0, -1)); }
      return [out, [3, 10, 11].map(second => keyed[second]), guide.step.name, key.getAttribute('role'), key.getAttribute('aria-valuenow'), key.getAttribute('aria-valuetext'), TANK().at, key.textContent]''')
    check('時間尺旁邊寫了可以點；滑鼠滑過、鍵盤左右鍵，看到的是同一句話', '點下面任一秒' in tip[7] and tip[0] == tip[1] and '在轉圈，等第3段' in tip[0][0] and tip[2] == '按下去就播' and tip[3:5] == ['slider', '12'] and '第12秒' in tip[5] and tip[6] == 12, tip)
    page.run(MAIN)

    check('第5步預設一秒一秒等，時間自己走是可以選的', page.run("return [...document.querySelectorAll('#acts button')].map(node => node.textContent)") == ['先等1秒', '改成時間自己走'], page.text('#acts'))
    wrong, words = [], {}
    for start in range(1, 9):
        page.run("toStep(AT('什麼時候播')); SETTLE(); if (guide.step.going) { guide.step.begin(); SETTLE(); }")
        for turn in range(start):
            page.run('HIT(value); SETTLE();', '再等1秒' if turn else '先等1秒')
            want = page.run('const steps = simulateBuffer({ net: FILM_NET, total: 10, slots: 3, start: 20 }).steps.slice(0, value); return [steps.length, steps.slice(-1)[0].count, steps.slice(-1)[0].link]', turn + 1)
            told = said(page)
            if '過了%d秒，存了%d段' % (want[0], want[1]) not in told or {'cut': '斷線' in told, 'full': '沒有地方放' in told, 'down': True}[want[2]] is not True:
                wrong.append((start, turn, told, want))
        if start == 4:
            words['等'] = said(page)
        page.run("HIT('現在開始播'); SETTLE();")
        want = page.run('const run = simulateBuffer({ net: FILM_NET, total: 10, slots: 3, start: value }), why = explainBuffer(run); return [run.stalls, run.waited, run.end, why.lost[0] || 0, run.steps.map(step => step.play)]', start)
        words[start], look = said(page), page.run("return [TANK().ops.map(step => step.play), TANK().at, [...document.querySelectorAll('#acts .main')].map(node => node.textContent)]")
        good = '一次都沒有轉圈' in words[start] and '第14秒' in words[start] if want[0] == 0 else '反而又轉圈' in words[start] and ('第%d秒' % want[3] + ('網路是通的' if start == want[3] else '和第%d秒網路是通的' % start if start == want[3] + 1 else '到第%d秒網路是通的' % start)) in words[start] and '少下載了%d段' % (start - want[3] + 1) in words[start] and '第%d秒才播完' % want[2] in words[start] if want[3] else '途中轉圈%d次，等了%d秒' % (want[0], want[1]) in words[start]
        if not good or look[0] != want[4] or look[1] != want[2] or look[2] != [('等3秒、4秒、5秒差在哪裡？' if start == 4 else '再試一次')]:
            wrong.append((start, words[start], want[:4], look))
    check('先等1到8秒，每一次等待和每一種結果，說的數字和原因都和演算法一樣', not wrong, wrong)
    late = page.run("""toStep(AT('什麼時候播')); SETTLE(); guide.step.begin(); const out = {}; for (let i = 0; i < 4; i++) { HIT(i ? '再等1秒' : '先等1秒'); SETTLE(); }
      HIT('再等1秒'); SETTLE(); out.full = [GEO(), PLATE(), document.querySelector('#note').textContent]; HIT('現在開始播'); out.stop = []; for (let i = 0; i < 1500 && guide.busy; i++) { T1(); if (TANK().spots.length === 2) out.stop.push([TANK().spots.join(), PLATE(), document.querySelector('#say').textContent, GEO().spin]); } SETTLE(); out.end = TANK().spots; return out""")
    check('多等的第5秒：網路是通的、3格都滿了，第4段停在外面沒有放進去', late['full'][0]['cells'] == [1, 2, 3] and late['full'][0]['fly'] == [4] and late['full'][0]['gate'] == [4] and not late['full'][0]['cut'] and '沒有空位，在等' in late['full'][1] and '第5秒網路是通的' in late['full'][2] and '停在外面' in late['full'][2], late['full'])
    check('後面轉圈的時候停下來2秒，把第5秒和第15秒一起圈起來，說第5秒少下載1段、現在接不上', len(late['stop']) > 60 and all(row[0] == '4,14' and row[3] for row in late['stop'][:60]) and '這1秒沒有下載到' in late['stop'][10][1] and '現在少1段' in late['stop'][10][1] and late['stop'][10][2] == '第5秒少下載1段，現在接不上', late['stop'][:1])
    check('第5步存太久的結果，沒地方放的那一秒會圈起來', late['end'] == [4, 14], late['end'])
    check('存了4秒只有3段，畫面同時說出秒數、段數和斷線', all(word in words['等'] for word in ('過了4秒', '存了3段', '1秒斷線')), words['等'])
    check('最多等到第8秒，不會等到尺放不下', page.run("toStep(AT('什麼時候播')); SETTLE(); if (guide.step.going) { guide.step.begin(); SETTLE(); } for (let i = 0; i < 8; i++) { HIT(i ? '再等1秒' : '先等1秒'); SETTLE(); } return [...document.querySelectorAll('#acts button')].map(node => node.textContent)") == ['現在開始播'])
    live = page.run("""toStep(AT('什麼時候播')); SETTLE(); guide.step.begin(); HIT('改成時間自己走'); STEP(3.1); const seen = [Math.ceil(TANK().at), !document.querySelector('#again').hidden]; document.querySelector('#again').click(); const at = TANK().at; STEP(1); seen.push(TANK().at === at); document.querySelector('#again').click(); HIT('現在開始播'); SETTLE();
      return [...seen, TANK().ops.filter(step => step.play === 'save').length]""")
    check('時間自己走：可以暫停，按下去之後從下一秒開始播', live[1] is True and live[2] is True and live[0] == live[3], live)
    page.run("guide.step.live = false; toStep(AT('差在哪裡')); SETTLE();")

    tale = {}
    for seconds in (3, 4, 5):
        page.run("HIT('先等' + value + '秒'); window.MID = []; for (let i = 0; i < 400 && guide.busy; i++) { T1(); MID.push(PLATE().join('、')); } SETTLE();", seconds)
        run = page.run('const run = simulateBuffer({ net: FILM_NET, total: 10, slots: 3, start: value }); return [run.steps[value - 1].count, run.waited, run.end]', seconds)
        tale[seconds] = [said(page), page.run('return TANK().spots'), page.run('return PLATE()'), page.run("return document.querySelector('#acts .choice.on').textContent"), page.run("return MID.join('｜')"), '先等%d秒，存了%d段，途中等%d秒，第%d秒播完' % (seconds, *run)]
    check('3秒、4秒、5秒可以直接切換比較，各自說出為什麼', '差1段' in tale[3][0] and '第9段' in tale[3][0] and tale[3][1] == [11] and '剛好接上' in tale[4][0] and '第9段也在這一秒下載好' in tale[4][0] and [tale[k][3] for k in (3, 4, 5)] == ['先等3秒', '先等4秒', '先等5秒'], tale)
    check('開播前等幾秒、存了幾段、途中等幾秒、第幾秒播完，四個數字分開寫，都和演算法一樣', all(item[5] in item[2] for item in tale.values()), [(item[5], item[2]) for item in tale.values()])
    check('先等4秒剛好，但是說清楚換一段網路答案就不一定是4秒', '答案就不一定是4秒' in tale[4][0], tale[4][0])
    check('先等5秒：尺上圈出第5秒沒下載到的機會，也圈出第15秒又轉圈', tale[5][1] == [4, 14] and '第16秒' in tale[5][5] and '這1秒本來可以多下載1段' in tale[5][4] and '第13秒' in tale[5][0] and '第15秒' in tale[5][0], tale[5])
    odd = page.run("""const out = [], c = document.querySelector('#c'); c.setPointerCapture = () => {}; for (const second of [2, 4, 9, 14]) { const at = app.scene.anchor('@sec' + second), spot = { clientX: at.x, clientY: at.y + 14, bubbles: true, cancelable: true };
      for (const type of ['pointermove', 'pointerdown', 'pointerup']) c.dispatchEvent(new PointerEvent(type, spot)); SETTLE(); out.push([second, TANK().at, TANK().spots.join(), document.querySelector('#say').textContent]); } return out""")
    check('點尺上的任何一秒，桌上就變成那一秒的樣子', all(item[1] == item[0] + 1 and item[2] == str(item[0]) and '第%d秒' % (item[0] + 1) in item[3] for item in odd), odd)
    page.run(MAIN)
    before = [said(page), page.run('return PLATE()')]
    page.run("HIT('4秒'); SETTLE();")
    told = [said(page), page.run('return PLATE()'), page.run("return document.querySelectorAll('#dims .focus').length")]
    check('第6步先讓玩家自己數等了幾秒，這時候畫面上沒有先寫出答案', '一共等了幾秒' in before[0] and not re.search(r'等[134]秒', ''.join(before[1])) and '4秒' not in before[0] and '開始前等1秒，途中等3秒，一共4秒' in told[0] and told[2] == 4, (before, told))
    page.run("HIT('把等待都搬到最前面'); SETTLE();")
    rows = page.run('return TANK().rows.map(row => row.steps.map(step => step.play))')
    check('把等待搬到前面：兩排都等4秒、都在第14秒播完，每一段都對得起來', '兩次都等了4秒' in said(page) and '第14秒播完' in said(page) and page.run('return PLATE()').count('第14秒播完') == 2 and [len(row) for row in rows] == [14, 14] and [sum(item in ('save', 'wait') for item in row) for row in rows] == [4, 4] and page.run('return TANK().rows[1].from.slice().sort((a, b) => a - b).join()') == ','.join(map(str, range(14))), (said(page), rows))
    check('前六步還沒有出現專有名詞', page.run('return window.WORDS') == '', page.run('return window.WORDS'))
    reel = page.run("""toStep(AT('按下去就播'), true); SETTLE(); const player = table.stage.stream.player, out = []; const at = value => { TANK().at = value; table.stage.stream.refresh(); const u = player.look; return [u.Done, u.Pan, u.Spin >= 0, table.stage.stream.now().shown || 0]; };
      TANK().ops.forEach((step, i) => { const now = [.2, .35, .6, .95].map(part => at(i + part)); if (step.play === 'wait') { if (now.some(item => item[0] !== now[0][0] || item[1] !== now[0][1] || !item[2] || item[3] !== step.shown) || Math.abs(now[0][0] - step.shown / 10) > 1e-6) out.push([i + 1, '轉圈的時候影片還在走', now]); }
        else if (Number.isInteger(step.play)) { const [early, , six, end] = now; if (early[3] !== step.play - 1 || six[3] !== step.play || end[3] !== step.play || !(early[0] <= (step.play - 1) / 10 + 1e-6 && early[0] < six[0] && six[0] < end[0] && end[0] <= step.play / 10 + 1e-6) || six[2] || end[2]) out.push([i + 1, '進度和這一段對不起來', now]); } }); SETTLE(); return out""")
    check('播放器的進度和正在播的那一段一樣，換下一段之前還是前一段，轉圈的時候畫面和進度都停住', reel == [], reel)
    page.run("window.FILMS = []; const stream = table.stage.stream; for (let n = 1; n <= 10; n++) { const x = stream.film(n).image.getContext('2d'), size = stream.film(n).image; FILMS.push([.12, .5, .88].map(u => [.15, .5, .85].map(v => [...x.getImageData(Math.floor(size.width * u), Math.floor(size.height * v), 1, 1).data.slice(0, 3)])).flat(2)); }")
    near = page.run("return FILMS.map((a, i) => Math.min(...FILMS.map((b, j) => (i === j ? 1e9 : a.reduce((sum, value, k) => sum + Math.abs(value - b[k]), 0) / a.length))))")
    check('影片10段的畫面都不一樣', min(near) > 12, [round(value) for value in near])
    check('第4站前六步：沒有程式錯誤', page.errors == [], page.errors)
    page.close()


def test_cards(browser):
    page = Page(browser, 1280, 720)
    page.run(CLOCK + TRUTH + DESK)
    page.run("openStation('stream'); SETTLE(); toStep(AT('牌子')); SETTLE();")
    check('先說它們靠牌子知道什麼時候該等、為什麼一開始是3張，畫面上只有空位牌和下載的手', '靠牌子知道什麼時候該等' in said(page) and '各做各的' in said(page) and '一開始有3個空位，所以先準備3張空位牌' in said(page) and page.run('return PLATE()') == ['空位牌3張', '下載的手上'], (said(page), page.run('return PLATE()')))
    spots, wrong, seen = ['padE', 'slot0', 'padD', 'padF', 'padP'], [], []
    for number, spot in enumerate(spots):
        for other in ('padE', 'padF', 'padD', 'padP', 'net'):
            if other != spot and page.run('return guide.step.fits(value)', other) and not (spot == 'padF' and other == 'padE'):
                wrong.append((number, '不該能點', other))
        ring = page.run("return document.querySelectorAll('#dims .focus').length")
        page.run("const c = document.querySelector('#c'), s = table.stage.stream.outline(value).map(app.scene.project), at = { clientX: s.reduce((sum, p) => sum + p.x, 0) / 4, clientY: s.reduce((sum, p) => sum + p.y, 0) / 4, bubbles: true, cancelable: true }; c.setPointerCapture = () => {}; for (const type of ['pointermove', 'pointerdown', 'pointerup']) c.dispatchEvent(new PointerEvent(type, at)); window.LEAST = 9; window.TOLD = []; for (let i = 0; i < 400 && guide.busy; i++) { T1(); LEAST = Math.min(LEAST, TOKENS()); const text = document.querySelector('#say').textContent; if (guide.busy && TOLD.at(-1) !== text) TOLD.push(text); } SETTLE();", spot)
        now = page.run("return [guide.step.turn, TANK().at, LEAST, CARDS7().filter(place => place === 'D' || place === 'P').join(), document.querySelector('#say').textContent, TOLD]")
        seen.append(now[3])
        if ring != (2 if spot == 'padF' else 1) or now[0] != number + 1 or now[1] != (1, 2, 3, 5, 6)[number] or now[2] != 3 or len(now[5]) != 1:
            wrong.append((number, ring, now))
    check('五個動作都可以直接點桌上圈起來的東西，點別的沒有反應，牌在動的時候下面只有一句話、不會換', not wrong, wrong)
    check('拿牌、放進去、翻面交出去、選片段牌再拿走、還回去：牌在誰手上都看得到，三張牌一直都在', seen == ['D', 'D', '', 'P', ''] and '又變回3張空位牌' in said(page), (seen, said(page)))
    page.run("toStep(AT('牌子')); SETTLE(); HIT('先拿一張空位牌'); SETTLE(); HIT('放進去'); SETTLE(); HIT('翻面'); SETTLE(); HIT('空位牌'); SETTLE();")
    slip = [said(page), page.run("return [...document.querySelectorAll('#acts .choice')].map(node => node.textContent + (node.disabled ? '（關）' : ''))"), page.run('return TANK().at')]
    page.run("HIT('片段牌'); SETTLE(); HIT('還回去'); SETTLE();")
    check('輪到播放要自己選牌：選空位牌會說為什麼不行，再選一次，不會直接做下去', '空位牌是在找地方放東西' in slip[0] and '已經放好的影片' in slip[0] and slip[1] == ['空位牌（關）', '片段牌'] and slip[2] == 3 and '又變回3張空位牌' in said(page), slip)
    check('不點桌上，用按鈕也能做完同樣的動作', '又變回3張空位牌' in said(page))
    page.run(MAIN)
    bets = {}
    for answer in ('2段', '3段', '一直放下去'):
        page.run("guide.step.begin(); SETTLE(); HIT(value); SETTLE();", answer)
        bets[answer] = [page.text('#say'), page.run('return PLATE()'), page.run('return GEO()')]
    look = bets['2段'][2]
    check('先猜可以連續放幾段，再看下載自己做到停下來：放了3段，空位牌拿光，手上沒有牌', all('放了3段就停下來了' in item[0] for item in bets.values()) and bets['3段'][0].startswith('猜對了') and not bets['2段'][0].startswith('猜對了') and '空位牌0張' in bets['2段'][1] and '下載在等空位牌' in bets['2段'][1] and look['waitD'] and not look['D'] and look['count'] == 3, bets)
    hang = page.run("HIT('播放拿走一段'); SETTLE(); return [GEO(), PLATE(), document.querySelector('#say').textContent, [...document.querySelectorAll('#acts button')].map(node => node.textContent), document.querySelector('#shade').children.length]")
    check('播放拿走一段就停住：位子空了、牌還在播放手上、下載還在轉圈，問為什麼還不動', hang[0]['count'] == 2 and hang[0]['P'] and hang[0]['waitD'] and not hang[0]['D'] and '空出來了' in hang[1] and '有空位了，下載怎麼還不動' in hang[2] and hang[3] == ['再等一下看看', '把牌交出去'] and hang[4] > 0, hang)
    linger = page.run("const old = GEO(); HIT('再等一下'); const ticks = []; let passed = 0; for (let i = 0; i < 400 && guide.busy; i++) { T1(); passed += 1 / 30; const text = PLATE().find(item => item.includes('過了')); if (text && ticks.at(-1) !== text) ticks.push(text); } SETTLE(); const now = GEO(); return [ticks, passed, JSON.stringify([old.cells, old.E, old.F, old.D, old.P]) === JSON.stringify([now.cells, now.E, now.F, now.D, now.P]), document.querySelector('#say').textContent]")
    check('再等一下：真的過了3秒，桌上完全沒有動，說下載那邊還沒收到消息', linger[0] == ['還在等，過了1秒', '還在等，過了2秒', '還在等，過了3秒'] and linger[1] > 3 and linger[2] and '還沒收到消息' in linger[3], linger)
    wake = page.run("HIT('把牌交出去'); return [FOLLOW(() => { const g = GEO(); return [g.P ? '播放手上' : '', g.D ? '下載手上' : '', g.waitD ? '在等' : '', g.cells.includes(5) ? '放好了' : '', PLATE().find(item => /空位牌了|在等空位牌/.test(item)) || ''].join('｜'); }), TANK().ops.slice(-3).map(step => step.kind + (step.wake || '')), document.querySelector('#say').textContent + document.querySelector('#note').textContent, PLATE()]")
    check('牌翻面、離開播放的手、走到下載手上，那一刻才不等了，然後下載自己把停住的那一段放進去', wake[1] == ['gived', 'work', 'give'] and wake[0][0] == '播放手上｜｜在等｜｜下載在等空位牌' and '｜｜在等｜｜下載在等空位牌' in wake[0] and '｜下載手上｜｜｜拿到空位牌了，現在可以繼續' in wake[0] and any('放好了' in item for item in wake[0]) and not any('下載手上｜在等' in item for item in wake[0]) and '播放一交出牌，下載就可以繼續了' in wake[2], wake)
    check('說清楚被叫醒不等於馬上執行，還要再排隊等CPU', '被叫醒只是就緒（Ready）' in wake[2] and '排隊等CPU' in wake[2] and '不用一直問' in wake[2], wake[2])
    check('等過、被叫醒過之前，沒有出現Semaphore這個名字', 'Semaphore' not in page.run("return document.querySelector('#guide').innerText + document.querySelector('#pins').innerText"))
    page.run("HIT('我自己按按看'); SETTLE();")
    log = []
    for text in ('下載', '下載', '下載', '下載'):
        page.run("HIT(value + '一段'); SETTLE();", text)
        log.append([page.run('return PLATE()'), page.run("return [...document.querySelectorAll('#acts .choice')].map(node => node.disabled)"), page.text('#say')])
    check('自己按：空位牌拿光，下載手上沒有牌、停在那裡等，按鈕不能按', '空位牌0張' in log[3][0] and '下載在等空位牌' in log[3][0] and log[3][1] == [True, False] and '空位牌拿光了' in log[3][2] and log[2][1] == [False, False], log[3])
    page.run("HIT('播放一段'); SETTLE();")
    check('自己按：播放交出牌，下載就可以繼續', '播放一交出牌，下載就可以繼續了' in said(page) and '下載在等空位牌' not in page.run('return PLATE()'), said(page))
    page.run("HIT('我自己按按看'); SETTLE(); HIT('播放一段'); SETTLE();")
    other = [page.run('return PLATE()'), page.text('#say'), page.run("return [...document.querySelectorAll('#acts .choice')].map(node => node.disabled)")]
    page.run("HIT('下載一段'); SETTLE();")
    check('反過來把片段牌拿光，播放會等，下載交牌就醒', '播放在等片段牌' in other[0] and '片段牌拿光了' in other[1] and other[2] == [False, True] and '下載一交出牌，播放就可以繼續了' in said(page), (other, said(page)))
    end = page.run("""HIT('我自己按按看'); SETTLE(); for (let i = 0; i < 24 && ![...document.querySelectorAll('#acts button')].some(node => node.textContent === '再來一次'); i++) { HIT(i % 2 ? '播放一段' : '下載一段'); SETTLE(); }
      return [document.querySelector('#say').textContent, [...document.querySelectorAll('#acts button')].map(node => node.textContent)]""")
    check('一直輪流按到影片下載完，會請他重來，不會卡住', '10段都下載好了' in end[0] and '再來一次' in end[1], end)
    left = page.run("const names = () => [...document.querySelectorAll('#acts button')].map(node => node.textContent); const out = []; while (names().includes('播放一段')) { HIT('播放一段'); SETTLE(); out.push(TANK().ops.at(-1).count); } return [out, document.querySelector('#say').textContent, names(), GEO()]")
    check('都下載好了還可以把剩下的播完，播完寫「10段都播完了」，3張都變回空位牌', '10段都播完了' in left[1] and left[2] == ['再來一次', '回到剛才'] and left[3]['end'] and left[3]['count'] == 0 and left[3]['E'] == 3 and left[3]['F'] == 0, left)
    page.run("HIT('再來一次'); SETTLE();")
    check('重來之後牌回到3張', on_desk(page, ('空位牌3張', '片段牌0張')), page.run('return PLATE()'))
    way = page.run('''const names = () => [...document.querySelectorAll('#acts button')].map(node => node.textContent), out = [];
      toStep(AT('換播放在等')); SETTLE(); toStep(AT('牌拿光了')); SETTLE(); out.push(names()); HIT('我自己按按看'); SETTLE(); HIT('下載一段'); SETTLE(); out.push(names()); HIT('回到剛才'); SETTLE(); out.push([document.querySelector('#say').textContent, names(), GEO().E]);
      for (const text of ['3段', '播放拿走一段', '把牌交出去']) { HIT(text); SETTLE(); } const old = [document.querySelector('#say').textContent, names(), GEO().cells.join()]; HIT('我自己按按看'); SETTLE(); HIT('播放一段'); SETTLE(); HIT('回到剛才'); SETTLE(); out.push(old, [document.querySelector('#say').textContent, names(), GEO().cells.join()]); return out''')
    check('「我自己按按看」猜之前和看完之後都找得到，按到一半可以回到原本的地方，桌上也變回去', '我自己按按看' in way[0] and way[1] == ['下載一段', '播放一段', '回到剛才'] and '可以連續放幾段' in way[2][0] and way[2][1] == way[0] and way[2][2] == 3 and '我自己按按看' in way[3][1] and way[3] == way[4], way)
    both = page.run('''const main = () => document.querySelector('#acts .main').textContent, step = guide.steps[AT('牌拿光了')], out = []; step.met = null; toStep(AT('牌拿光了')); SETTLE(); for (const text of ['我自己按按看', '播放一段', '下載一段']) { HIT(text); SETTLE(); } out.push(main()); HIT('換下載在等'); SETTLE(); out.push(document.querySelector('#say').textContent); for (const text of ['3段', '播放拿走一段', '把牌交出去']) { HIT(text); SETTLE(); } out.push(main()); return out''')
    check('自己按的時候先遇到播放在等，看完會接著看下載在等，不會漏掉一邊', both == ['換下載在等呢？', '都沒有人來拿走的話，可以連續放幾段？', '要是換播放在等呢？'], both)
    page.run("toStep(AT('換播放在等')); SETTLE();")
    turn = [said(page), page.run('return GEO()'), page.run("return [...document.querySelectorAll('#acts button')].map(node => node.textContent)")]
    page.run("HIT('播放'); SETTLE();")
    slip = said(page)
    given = page.run("HIT('下載'); return [FOLLOW(() => { const g = GEO(); return [g.waitP ? '在等' : '', g.P ? '播放手上' : ''].join('｜'); }), document.querySelector('#say').textContent, GEO().film]")
    check('換播放在等：由玩家判斷要誰做完它才會動，選錯會說為什麼', '誰做完它才會動' in turn[0] and turn[1]['waitP'] and turn[1]['count'] == 0 and turn[1]['F'] == 0 and turn[2] == ['下載', '播放'] and '播放自己就在等，手上沒有牌' in slip, (turn, slip))
    check('反方向也一樣：片段牌到了播放手上，那一刻才不等了，接著播第2段', given[0][:2] == ['在等｜', '｜播放手上'] and '兩邊用的是同一套辦法' in given[1] and given[2] == 2, given)
    page.run(MAIN)
    check('最後才說這種牌叫Semaphore，拿牌是wait，交牌是signal，而且說真的電腦裡是兩個數字，沒有牌', all(word in said(page) for word in ('Semaphore', 'wait', 'signal', '沒有真的牌', '兩個分開的數字')) and page.run('return PLATE()') == ['可以拿的空位：2', '可以拿的片段：1', '拿牌：wait', '交牌：signal'], (said(page), page.run('return PLATE()')))
    check('第4站第7步：沒有程式錯誤', page.errors == [], page.errors)
    page.close()


TOKEN_STATES = [
    ('1 三格全空，沒有人拿牌', "BEGIN('牌子');", (3, 3, 0, False, False), ['空位牌3張', '下載的手上'], ['下載：先拿一張空位牌'], '先準備3張空位牌'),
    ('2 下載拿了空位牌，還沒放進去', "CLICKS('先拿一張空位牌');", (3, 2, 0, True, False), ['空位牌2張', '下載的手上'], ['把第1段放進去'], '看起來還有3個空格，空位牌卻只剩2張'),
    ('3 已經放進去，片段牌還沒交', "CLICKS('放進去');", (2, 2, 0, True, False), ['空位牌2張', '下載的手上'], ['把牌翻面，交出去'], '交到那一堆，播放就看得到'),
    ('4 片段牌交出去了', "CLICKS('翻面');", (2, 2, 1, False, False), ['空位牌2張', '片段牌1張', '下載的手上', '播放的手上'], ['空位牌', '片段牌'], '它要先拿哪一種牌'),
    ('5 播放拿了片段牌，還沒取走', "HIT('片段牌'); UNTIL(4);", (2, 2, 0, False, True), ['空位牌2張', '片段牌0張', '下載的手上', '播放的手上'], [], ''),
    ('6 取走片段，空位牌還沒還', 'SETTLE();', (3, 2, 0, False, True), ['空位牌2張', '片段牌0張', '下載的手上', '播放的手上'], ['把牌翻回來，還回去'], '空位牌還在播放手上'),
    ('7 空位牌一還，等著的下載馬上拿到', "BEGIN('牌拿光了'); CLICKS('3段', '播放拿走一段'); HIT('把牌交出去'); UNTIL(19); for (let i = 0; i < 3; i++) T1();", (1, 0, 2, True, False), ['空位牌0張', '片段牌2張', '拿到空位牌了，現在可以繼續', '播放的手上'], [], ''),
    ('8 10段全部播完', "SETTLE(); HIT('我自己按按看'); SETTLE(); for (let i = 0; i < 9; i++) { HIT('下載一段'); SETTLE(); HIT('播放一段'); SETTLE(); }", (3, 3, 0, False, False), ['空位牌3張', '片段牌0張', '下載的手上', '播放的手上'], ['再來一次', '回到剛才'], '兩邊都沒有等過')
]


def test_tokens(browser):
    page = Page(browser, 1280, 720)
    page.run(CLOCK + TRUTH + DESK + REACH)
    page.run("openStation('stream'); SETTLE();")
    for name, act, want, plates, buttons, words in TOKEN_STATES:
        got = page.run(act + " return [NOW(), guide.busy ? [] : [...document.querySelectorAll('#acts button:not([disabled])')].map(node => node.textContent)]")
        g = got[0]['g']
        desk = (g['seats'] - g['count'], g['E'], g['F'], g['D'], g['P'])
        shown = [item for item in got[0]['plates'] if re.search('牌|手上', item)]
        fair = desk[0] == desk[1] + (g['D'] and name[0] in '27') + (g['P'] and name[0] == '6')
        good = desk == want and sorted(shown) == sorted(plates) and got[1] == buttons and words in got[0]['say'] + got[0]['note'] and fair
        check('第7步的8種狀態：%s（空格%d、能拿的空位%d、能拿的片段%d），牌在誰手上、名牌、說明和能按的按鈕都對' % (name, *want[:3]), good, (desk, shown, got[1], got[0]['say'], got[0]['note']))
    check('第7步的8種狀態：沒有程式錯誤', page.errors == [], page.errors)
    page.close()


TRUTH = r"""window.T1 = () => { FAKE += 1000 / 30; loop(FAKE); };
window.GEO = () => { const s = table.stage.stream, st = s.state, V = app.scene.debug.THREE.Vector3, at = node => node.getWorldPosition(new V()), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const mid = name => { const list = s.outline(name); return list.reduce((sum, p) => sum.add(p), new V()).divideScalar(list.length); };
  const kids = s.group.children, size = (node, w, h) => node.isMesh && node.geometry.parameters && Math.abs(node.geometry.parameters.width - w) < 1e-6 && Math.abs(node.geometry.parameters.height - h) < 1e-6;
  const cards = s.vital.slice(0, 12), seats = Array.from({ length: st.slots }, (_, i) => mid('slot' + i)), rest = new Set(), cells = seats.map(seat => { let best = null; cards.forEach((card, i) => { if (!card.visible || card.scale.x < .2 || flat(at(card), seat) > .03 || Math.abs(at(card).y - seat.y) > .06) return; if (!best || at(card).y > at(cards[best - 1]).y) best = i + 1; }); if (best) rest.add(best); return best; });
  const net = s.anchor('net'), spot = table.stage.world(net.u, 0, net.v - 3.65), base = cards.map((card, i) => (card.visible && card.scale.x > .2 && Math.abs(at(card).x - spot.x) < .29 && Math.abs(at(card).z - spot.z) < .37 ? i + 1 : 0)).filter(Boolean);
  /* 離開底座、停在暫存區門口的那一張 */
  const gate = cards.map((card, i) => (base.includes(i + 1) && flat(at(card), spot) > .06 ? i + 1 : 0)).filter(Boolean);
  const tokens = s.vital.filter(node => node.isGroup && node.visible && node.scale.x > .9);
  const near = (token, name) => flat(at(token), mid(name)) < .035;
  const pile = name => { const c = mid(name), list = s.outline(name), wide = Math.abs(list[1].x - list[0].x) / 2; return tokens.filter(token => Math.abs(at(token).z - c.z) < .03 && Math.abs(at(token).x - c.x) < wide && Math.abs(at(token).y - c.y) < .03).length; };
  const spinners = kids.filter(node => size(node, 1.5, 1.5)), films = Array.from({ length: 12 }, (_, i) => s.film(i + 1)), look = s.player.look;
  const seatOf = (x, y) => { let best = -1, near = 1e9; seats.forEach((p, i) => { const q = app.scene.project(p), d = Math.hypot(q.x - x, (q.y - y) * .3); if (d < near) { near = d; best = i; } }); return best; };
  const tag = [...document.querySelectorAll('.plate.take.on')][0], box = tag && tag.getBoundingClientRect(), still = tag && tag.lastSpot === tag.style.transform; if (tag) tag.lastSpot = tag.style.transform;
  /* 下一個播的是號碼最小的那一段。故意蓋掉的那一次，讀的位置還是照順序，所以是最前面那一格 */
  const low = Math.min(...cells.filter(Boolean)), aimed = !tag || !still || (Boolean(guide.reel) && cells.every(n => !n)) || cells[seatOf(box.left + box.width / 2, box.top)] === low;
  const goal = kids.filter(node => size(node, 4.3, 2.75)).filter(node => node.visible).map(node => { let best = -1, near = 1e9; seats.forEach((p, i) => { const d = flat(at(node), p); if (d < near) { near = d; best = i; } }); return best; })[0];
  return { cells: cells, aimed: aimed, goal: goal === undefined ? null : goal, base: base, gate: gate, count: rest.size, seats: st.slots, fly: cards.map((card, i) => (card.visible && card.scale.x > .2 && !rest.has(i + 1) ? i + 1 : 0)).filter(Boolean), cut: kids.filter(node => size(node, 4.3, 1.9)).map(node => node.visible)[1] === true,
    film: films.indexOf(s.player.material.map) + 1, spin: look.Spin >= 0, begun: look.Done > 0 || look.Pan > 0, end: look.Done >= .999, total: st.total,
    D: st.cards > .9 && tokens.some(token => near(token, 'padD')), P: st.cards > .9 && tokens.some(token => near(token, 'padP')), E: st.cards > .9 ? pile('padE') : null, F: st.cards > .9 ? pile('padF') : null, waitD: spinners[0].visible, waitP: spinners[1].visible }; };
window.RULES = [
  /* 播放器 */
  [/^播第(\d+)段$/, (g, n) => g.begun && g.film === n && !g.spin], [/^播放中$/, g => g.begun && !g.spin], [/^播完了$/, g => g.film === g.total && !g.spin && g.end], [/還沒開始播$/, g => !g.begun],
  [/轉圈圈，等第(\d+)段/, (g, n) => g.spin && g.film === (g.begun ? n - 1 : 1)], [/它在等第(\d+)段|^存的播完了，第(\d+)段還在下載/, (g, a, b) => g.spin && g.film === (a || b) - 1], [/播放只能先停住|存的早就播完了|^現在少1段$|現在接不上$|^轉圈圈了/, g => g.spin],
  [/^這是先存的第(\d+)段$/, (g, n) => g.film === n && !g.spin], [/^先存的最後1段$/, g => g.count === 0 && g.begun && !g.spin], [/^現在應該播第1段$/, g => g.film === 4], [/還有第(\d+)段可以播$/, (g, n) => g.film === n || g.cells.includes(n) || g.fly.includes(n)],
  [/^(\d+)段都播完了/, (g, n) => g.film === n && g.end], [/^第\d+秒要播第(\d+)段，可是它這一秒還在下載/, (g, n) => g.spin && g.base.includes(n)], [/^第\d+秒播第(\d+)段，第(\d+)段也在這一秒下載好/, (g, a, b) => g.film === a && g.base.includes(b)], [/^第(\d+)段本來第\d+秒會下載好/, (g, n) => g.spin && g.base.includes(n)],
  /* 暫存區 */
  [/中間只有(\d+)個位子/, (g, n) => g.seats === n], [/^第(\d+)段拿去播了，不用再留，位子才讓給第(\d+)段。格子繞回來用，還是照號碼播，下一個是第(\d+)段/, (g, a, b, n) => g.film === a && g.cells.includes(b) && Math.min(...g.cells.filter(Boolean)) === n],
  [/第(\d+)段下載到一半，還放在下載那邊/, (g, n) => g.base.includes(n)], [/^第\d+秒斷線，沒有下載到/, g => g.cut], [/^下一個播$/, g => g.aimed],
  [/^暫存區是空的$|暫存區是空的，沒有片段牌/, g => g.count === 0], [/^存了(\d+)段$|^過了\d+秒，存了(\d+)段/, (g, a, b) => g.count === (a || b)], [/(?<!有網路，可是)(\d+)個位子都滿了/, (g, n) => g.seats === n && g.count === n], [/(\d+)個位子都是空的/, (g, n) => g.seats === n && g.count === 0],
  [/還有(\d+)個空位/, (g, n) => g.seats - g.count === n], [/暫存區還有(\d+)段/, (g, n) => g.count === n], [/還有(\d+)段沒播/, (g, n) => g.count === n], [/暫存區裡還有東西/, g => g.count > 0], [/暫存區裡還有空位/, g => g.count < g.seats],
  [/^空出來了$/, g => g.cells[1] === null], [/^第(\d+)段被蓋掉了$/, (g, n) => g.count === 3 && !g.cells.includes(n) && g.cells.some(m => m > n + 2)], [/^順序錯了$/, g => g.count === 0], [/^現在應該播第(\d+)段$/, (g, n) => g.film === n + 3],
  [/^第(\d+)段(?:下載)?好了$|第(\d+)段下載好了，停在外面/, (g, a, b) => g.fly.includes(a || b) && !g.base.includes((a || b) + 1) && g.count === g.seats], [/^它最早放進來|^位子都滿了，搬走第/, g => g.count === g.seats], [/^換個情況：影片還沒開始播，(\d+)個位子就放滿了/, (g, n) => !g.begun && g.count === n], [/^對，要等。第(\d+)段還沒播，要留著/, (g, n) => g.cells.includes(n) && g.film < n && g.count === g.seats], [/最早放進來的是第(\d+)段/, (g, n) => Math.min(...g.cells) === n], [/^這次先等。播放一段/, g => g.count === g.seats],
  /* 下載 */
  [/^下載第(\d+)段$|第(\d+)段還在下載/, (g, a, b) => g.fly.includes(a || b)], [/^斷線了$/, g => g.cut], [/^(?:下載)?在等空位$/, g => g.fly.length > 0 && g.count === g.seats], [/^沒有空位，在等$|^沒有空位，下載在等$|^下載只能等/, g => g.count === g.seats], [/^全部下載好了$|^下載完了$|段都下載好了/, g => !g.base.length],
  [/第(\d+)段沒地方放|第(\d+)段沒有地方放/, (g, a, b) => g.fly.includes(a || b) && g.count === g.seats], [/^等空位$/, g => g.count === g.seats], [/^等片段$/, g => g.count === 0], [/^這一秒下載好，下一秒才能播$/, g => g.spin && g.count === 1], [/沒有下一段可以播，播放只能等/, g => g.spin && g.count === 0],
  [/^下載到一半的，還放在左邊$/, g => g.base.length === 1], [/^有空位了$/, g => g.count < g.seats && g.fly.length > 0],
  /* 牌 */
  [/^拿到牌，就一定有地方放$/, g => g.D && g.count < g.seats], [/^空位牌又是(\d+)張/, (g, n) => g.E === n && g.F === 0],
  [/^看起來還有(\d+)個空格，空位牌卻只剩(\d+)張/, (g, a, b) => g.seats - g.count === a && g.E === b && g.D], [/^一開始有3個空位，所以先準備3張空位牌/, g => g.count === 0 && (g.E === 3 || g.E === null)], [/^可是空位牌還在播放手上/, g => g.P && g.count === 0 && g.E === 2],
  [/空位牌(\d+)張|可以拿的空位：(\d+)|現在有(\d+)張空位牌|又變回(\d+)張空位牌/, (g, a, b, c, d) => g.E === (a || b || c || d || 0)], [/片段牌(\d+)張|可以拿的片段：(\d+)/, (g, a, b) => g.F === (a || b || 0)],
  [/下載拿著牌|牌還在下載手上|下載拿到1張空位牌|下載醒了|拿到空位牌了|^有了這張牌|^牌先留在手上$/, g => g.D], [/^放好了，怎麼讓播放知道/, g => g.D && g.cells[0] === 1], [/播放拿著牌|牌還在播放手上|播放拿到1張片段牌|播放醒了|拿到片段牌了/, g => g.P], [/^拿走以後，那個位子又空了$/, g => g.P && g.count === 0],
  [/下載在等空位牌|沒有空位牌，下載在等|空位牌拿光了，下載只能等|還在等，過了|放了3段就停下來了|空位牌拿光了，下載手上沒有牌/, g => g.waitD && !g.D], [/播放在等片段牌|片段牌拿光了，播放只能等|播放自己就在等，手上沒有牌|這次換播放在等，誰做完/, g => g.waitP && !g.P],
  [/空位牌拿光了/, g => g.E === 0], [/片段牌拿光了|沒有片段牌可以拿/, g => g.F === 0], [/^有空位了，下載怎麼還不動|^位子早就空了，下載那邊還沒收到消息/, g => g.waitD && !g.D && g.count < g.seats]
];
window.HINTS = new Map(); window.HINT = null; window.BAD = new Map(); window.LOOKED = 0; window.LOST = new Set(); window.HOPS = new Map();
window.TRUE_ = () => { LOOKED++;
  if (table.state.set !== 'stream' || app.camera === 'screen' || app.scene.arriving < .8 || table.state.sink > .01 || table.state.mat < .99) return;
  const g = GEO(), step = guide.step.name, side = table.stage.stream.state.duel > .05, second = /^第\d+秒：/.test(document.querySelector('#say').textContent);
  const said = [...document.querySelectorAll('.plate.on:not(.aside)')].map(node => [node.textContent, '名牌']).concat([[document.querySelector('#say').textContent, '下面'], [document.querySelector('#note').textContent, '下面']]);
  /* 動畫途中下面那一句，每次出現各停了多久，記最短的那一次 */
  const hint = guide.busy && document.querySelector('#guide').classList.contains('watching') ? step + '｜' + document.querySelector('#say').textContent : null;
  if (HINT && HINT.text !== hint) { const old = HINTS.get(HINT.text); if (!old || HINT.run < old) HINTS.set(HINT.text, HINT.run); HINT = null; }
  if (hint) { HINT = HINT || { text: hint, run: 0 }; HINT.run++; }
  const now = new Set();
  /* 格子底下畫著「下一個放」的那一格，接下來真的要有東西放進去。只比上一個畫面還看得到的，倒帶和直接跳過去的不算 */
  const at = table.stage.stream.state.at, had = window.HAD;
  if (had && had.step === guide.step && had.goal !== null && at > had.at && at - had.at < .3) g.cells.forEach((n, i) => { if (n && !had.cells[i] && i !== had.goal) now.add([step, '桌上', '「下一個放」在第' + (had.goal + 1) + '格，第' + n + '段卻放到第' + (i + 1) + '格', '下一個放'].join('｜')); });
  window.HAD = { step: guide.step, cells: g.cells, goal: g.goal !== null && g.cells[g.goal] === null ? g.goal : null, at: at };
  for (const [text, where] of said) { if (!text) continue; let known = false;
    for (const [rule, good] of RULES) { const found = text.match(rule); if (!found) continue; known = true; if (side || (where === '下面' && second)) continue; if (!good(g, ...found.slice(1).map(Number).map(n => (Number.isNaN(n) ? 0 : n)))) now.add([step, where, text, rule.source].join('｜')); }
    if (!known) LOST.add(where + '｜' + text.replace(/\d+/g, '#')); }
  for (const key of now) { const row = BAD.get(key) || { run: 0, most: 0, all: 0, geo: null }; row.run++; row.all++; if (row.run > row.most) { row.most = row.run; row.geo = JSON.stringify(g); } BAD.set(key, row); }
  for (const [key, row] of BAD) if (!now.has(key)) row.run = 0;
  /* 同一塊名牌還在同一步裡面，卻收起來又跑出來 */
  for (const item of guide.labels) { const on = item.node.classList.contains('on'), hid = on && item.node.classList.contains('aside'), old = item.node.hop || { hid: false, count: 0 }; if (on && !hid && old.hid) old.count++; if (!on) old.hid = false; else old.hid = hid; item.node.hop = old; if (old.count) { const key = step + '｜' + item.node.textContent.replace(/\d+/g, '#'); if (item.node.hopped !== old.count) { const seen = HOPS.get(key) || []; seen.push('走到' + table.stage.stream.state.at.toFixed(2) + '「' + item.node.textContent + '」'); HOPS.set(key, seen); item.node.hopped = old.count; } } } };
window.PLAYED = () => { for (let i = 0; i < 4000 && (guide.busy || guide.tweens.length || guide.reel || app.scene.moving); i++) { T1(); TRUE_(); } for (let i = 0; i < 6; i++) { T1(); TRUE_(); } };"""
GENERAL = """
下面｜#個位子，先等#秒，途中等了#秒
下面｜#個位子，先等幾秒再播？
下面｜#塊等待會跑到哪裡？
下面｜Bounded是有限的意思。這裡的規則是一段都不能丟，所以滿了要等，空了也要等。有些視訊通話趕時間，會直接丟掉來不及播的。
下面｜empty是還能拿幾個空位，full是還能拿幾段。桌上用同一張牌翻面，真的是兩個分開的數字。
下面｜wait()把數字減#，不夠減就先停住。signal()把數字加#，有人在等就叫醒他。
下面｜一個一直做新的放進去，一個一直拿去用。
下面｜一個放、一個拿，位置分開，先後有Semaphore管。要是兩個下載都要改同一個位置，就可能互相蓋掉，常見的做法是用第#站的鎖，讓它們輪流改。
下面｜一模一樣，還是轉圈#次
下面｜一直按同一個，它要的那種牌就會愈來愈少。
下面｜下載#段要#秒，可是影片#秒就播掉#段。
下面｜下載一交出牌，播放就可以繼續了
下面｜下載做新的，是生產者。播放拿去用，是消費者。暫存區（Buffer）滿了下載等，空了播放等。
下面｜下載到了嗎？
下面｜下載是Producer，播放是Consumer
下面｜下載跟得上嗎？
下面｜中間叫Bounded Buffer
下面｜這是故意做錯的。能不能搬走，要看之後還用不用、拿掉還找不找得回來。
下面｜能不能搬走，要看之後還用不用、拿掉還找不找得回來。
下面｜先回到剛才
下面｜位子都固定#個，一樣第#秒播完，只是先等完。影片只有#段，先存#段就夠播到最後，#個位子也放得下。
下面｜位子都是#個，只改等幾秒
下面｜先不要下載，一直按「播放一段」。
下面｜先等#秒，剛好存滿#段。是算好的，還是猜中的？
下面｜先等#秒，只存到#段。後面斷線的時候用完了，下一段來不及接上。
下面｜先等#秒，看放得下幾段
下面｜先等#秒，途中就一次都不轉了
下面｜先等#秒：剛好接上
下面｜先等#秒：差#段
下面｜先等#秒：有#秒沒有用到
下面｜先播到第一次斷線
下面｜先讓影片轉圈圈
下面｜兩個Semaphore，各記各的數字
下面｜兩次都等了#秒，也都在第#秒播完。先等完，看起來就一路順順的。
下面｜兩邊同一時間最多都只存#段。空位一直都夠，卡住的是下一段還沒下載好。
下面｜兩邊用的是同一套辦法
下面｜再看一次
下面｜再等多久都一樣，要有人告訴它。
下面｜前提是下載一直比播放慢，存進去的趕不上播掉的。有些播放器會降低畫質，讓每一段需要下載的資料變少。
下面｜剛才下載一放好，播放就自己動了。它怎麼知道的？先記著。
下面｜剛才播放一拿走，下載就自己動了。它怎麼知道的？先記著。
下面｜同一段網路再來一次，先等幾秒再播？
下面｜哪裡會轉圈圈？
下面｜在等的那一邊什麼都不用做，另一邊做完，它就自己接下去。
下面｜多#個位子，會不會更早播完？
下面｜多#個位子，會不會比較順？
下面｜#個和#個位子，都在第#秒播完
下面｜如果直播一直繼續，先存的最後還是會用完
下面｜它們各做各的，靠牌子知道什麼時候該等
下面｜它手上沒有牌，不能拿。讓下載做一段，看看會怎樣。
下面｜它手上沒有牌，不能放。讓播放做一段，看看會怎樣。
下面｜少下載那#段，後來怎麼了？
下面｜後面呢？
下面｜後面都一樣，快轉看完
下面｜後面還會不會轉圈？
下面｜拿到牌才拿走第#段
下面｜拿得到牌就做，拿不到就等，所以不會蓋掉，也不會拿到空的。做完把牌交出去，對方就可以繼續。
下面｜拿牌叫wait()，交牌叫signal()
下面｜按一次，它會自己拿牌、做事、交牌。
下面｜按下去就播的那一次，一共等了幾秒？
下面｜換成把#個位子都放滿
下面｜換播放了，它要先拿哪一種牌？
下面｜撐得過這#秒嗎？
下面｜撐過去了，途中一次都沒有轉圈
下面｜播出來會是什麼順序？
下面｜播放一交出牌，下載就可以繼續了
下面｜播放現在要做的，是拿一段影片來播。
下面｜播放要找的，是已經放好的影片。再選一次。
下面｜斷線前手上有#段，網路要斷#秒，不夠播。#個位子已經放滿，再等也放不下更多。
下面｜斷線前手上有#段，網路要斷#秒，不夠播。晚一點開始播，能多存一點。
下面｜斷線時用了#段。網路剛恢復，第#段還沒下載好，所以還要多準備#段。想在第#秒開始播，又一路播完，這次就得先存#段。
下面｜每播一段就要等一段。換成#個位子，會不會比較順？
下面｜牌拿光了還想做，會怎麼樣？
下面｜牌會怎麼走？
下面｜牌沒有變多，也沒有變少，只是翻面、換人拿。
下面｜猜對了，開始前等#秒，途中等#秒，一共#秒
下面｜目標一樣，途中都不轉圈，第#秒播完。
下面｜目標：途中都不轉圈，也不要比剛才的第#秒晚播完。尺上標了哪幾秒會斷線。
下面｜看下載放到第幾段停下來
下面｜看牌會到哪裡
下面｜看看下載什麼時候才會動
下面｜看看下載會不會自己動
下面｜看看中間還有什麼。
下面｜看看播放什麼時候才會動
下面｜看看播放會不會自己動
下面｜真的播一次，不過網路中間會斷線
下面｜空了，播放要等。滿了，下載要等
下面｜空位牌是在找地方放東西
下面｜第#段會怎麼樣？
下面｜第#段要下載多久？
下面｜第#秒到第#秒有網路，可是#個位子都滿了，沒地方放。斷線前手上還是#段，網路要斷#秒，不夠播。
下面｜第#秒到第#秒網路是通的，可是沒地方放，少下載了#段，後面就接不上。第#秒才播完。
下面｜第#秒到第#秒都沒有網路。都先等#秒，看哪一種撐得過。
下面｜第#秒網路是通的，可是沒地方放，少下載了#段，後面就接不上。第#秒才播完。
下面｜第#秒開始斷線。你多等了#秒，手上還是#段，比先等#秒晚#秒播完。
下面｜第#秒，下載在做什麼？
下面｜第#秒，有沒有東西可以播？
下面｜第一次等#秒，第二次等#秒，都是斷線後存的播完了。
下面｜等久一點，反而又轉圈了
下面｜等待沒有不見，只是搬到最前面
下面｜拿不到牌就等待（Waiting），不用一直問。真的電腦裡，被叫醒只是就緒（Ready），還要像第#站那樣排隊等CPU。
下面｜網路斷了，影片會馬上停嗎？
下面｜要播的第#段在哪裡？
下面｜要是網路沒斷，只是一直很慢呢？
下面｜要有人先放一段進來，才有片段牌可以給它。
下面｜誰把它叫醒的？
下面｜跟著這一段影片走
下面｜途中一次都沒有轉圈，第#秒播完
下面｜途中會不會轉圈圈？
下面｜途中沒有轉圈，可是第#秒才播完
下面｜途中轉圈#次，等了#秒
下面｜途中轉圈#次，等了#秒，第#秒播完
下面｜這一面代表可以放，翻過來就代表可以拿。交到那一堆，播放就看得到。
下面｜生產者消費者問題（Producer-\u2060Consumer）
下面｜這幾秒有沒有下載到？
下面｜這次先一直播放，不要下載，看看會怎樣。
下面｜這次會斷#秒，原本#個位子夠嗎？
下面｜這次讓播放先做
下面｜這種牌叫號誌（Semaphore）
下面｜這裡一秒算一步：#秒播#段，網路通的時候#秒下載#段。影片一共#段。
下面｜這裡沒有另外加鎖（Mutex）
下面｜還沒播的第#段不見了，播成#、#、#
下面｜那先等#秒的那一次呢？把這#塊都搬到最前面看看。
下面｜都先等#秒，同一時間最多都只存#段，#個位子就夠放，所以一樣第#秒開始播。下載或播放快慢不同，需要幾段也會變。
下面｜都沒有人來拿走的話，可以連續放幾段？
下面｜開始前等#秒，途中等#秒，一共#秒
下面｜開始播之前等的也要算。
下面｜電腦裡沒有真的牌，是兩個分開的數字，各記各的。wait是拿牌，signal是交牌。
名牌｜#個位子
名牌｜#個位子：轉圈#次，第#秒播完
名牌｜#段要#秒
名牌｜Bounded Buffer
名牌｜Consumer
名牌｜Producer
名牌｜empty
名牌｜full
名牌｜signal()
名牌｜wait()
名牌｜一個在拿
名牌｜一個在放
名牌｜下載
名牌｜下載#段要#秒
名牌｜下載的手上
名牌｜下載：放進去
名牌｜下載：負責放進去
名牌｜交牌 signal()
名牌｜交牌：signal
名牌｜先等#秒
名牌｜先等#秒：轉圈#次，第#秒播完
名牌｜先等#秒，存了#段，途中等#秒，第#秒播完
名牌｜先等#秒，途中不用等
名牌｜從這裡開始，有#秒沒有下載到
名牌｜拿牌 wait()
名牌｜拿牌：wait
名牌｜按下去就播
名牌｜按下去就播：先等#秒，途中等#秒
名牌｜播#秒，就要等#秒
名牌｜播#秒，等#秒
名牌｜播出來的順序
名牌｜播放的手上
名牌｜播放：拿出來
名牌｜播放：負責拿出來
名牌｜暫存區：先放在這裡
名牌｜有限的暫存區 Bounded Buffer
名牌｜消費者
名牌｜消費者 Consumer
名牌｜片段 full
名牌｜生產者
名牌｜生產者 Producer
名牌｜空位 empty
名牌｜第#秒播完
名牌｜這#秒本來可以多下載#段
名牌｜這#秒沒有下載到
名牌｜還在下載
名牌｜點下面任一秒，看看當時發生了什麼
"""
WAYS = [
    ('換你來等', '先滿再空，選等', ['下載一段', '下載一段', '下載一段', '不行，先等', '播放一段', '播放一段', '播放一段', '播放一段', '播放一段', '下載一段', '搬走會怎樣', '回到剛才']),
    ('換你來等', '一直輪流按到播完', ['下載一段', '播放一段'] * 8 + ['播放一段', '再來一次']),
    ('換你來等', '一直往反方向按', ['下載一段', '播放一段', '下載一段', '播放一段', '下載一段', '下載一段', '播放一段', '下載一段']),
    ('不等會怎樣', '跳過第2步，選搬走，重播，接著等', ['可以，搬走', '重播', '回到剛才，改成等', '播放一段']),
    ('按下去就播', '猜錯再重播', ['按下去就播', '會', '重播']),
    ('什麼時候播', '先等2秒', ['等1秒', '等1秒', '現在開始播', '重播']),
    ('什麼時候播', '先等5秒', ['等1秒'] * 5 + ['現在開始播', '重播']),
    ('什麼時候播', '先等8秒', ['等1秒'] * 8 + ['現在開始播']),
    ('差在哪裡', '三種都看', ['4秒', '5秒', '重播', '3秒']),
    ('等待去哪了', '數錯', ['3秒', '搬到最前面', '重播']),
    ('牌子', '先選錯牌', ['下載', '放進去', '翻面', '空位牌', '片段牌', '重播', '還回去', '重播']),
    ('牌拿光了', '再等一下看看', ['2段', '重播', '播放拿走', '再等一下', '把牌交出去', '重播']),
    ('牌拿光了', '自己按，先拿光空位牌', ['自己按'] + ['下載一段'] * 4 + ['播放一段', '重播']),
    ('牌拿光了', '自己按到一半，回到剛才', ['自己按', '下載一段', '播放一段', '回到剛才', '3段']),
    ('牌拿光了', '自己輪流按到播完', ['自己按'] + ['下載一段', '播放一段'] * 9 + ['再來一次', '回到剛才']),
    ('牌拿光了', '自己按，先拿光片段牌', ['自己按', '播放一段', '下載一段', '重播', '自己按', '回到剛才']),
    ('換播放在等', '先選錯邊', ['播放', '下載', '重播']),
    ('一次斷5秒', '3個位子', ['3個就夠', '重播', '改等幾秒', '等3秒', '現在開始播', '重播', '換幾個位子']),
    ('一次斷5秒', '12個位子只存3秒', ['換成12個', '改等幾秒', '等3秒', '現在開始播']),
    ('一次斷5秒', '12個位子存9秒', ['換成12個', '改等幾秒', '等3秒', '等3秒', '等3秒', '現在開始播']),
    ('一次斷5秒', '6個位子存太久', ['換成6個', '改等幾秒', '等3秒', '等3秒', '等1秒', '等1秒', '現在開始播']),
    ('網路很慢', '重播', ['播播看', '重播', '會']),
    ('生產者消費者', '每一組名詞', ['對照', '中間', '數量', '拿和交', '鎖', '收起']),
    ('回到影片', '跟作業系統的關係', ['重播', '這跟作業系統'])
]


def by_second(net, total, slots, start, each=1):
    tray, shown, got, part, rows = 0, 0, 0, 0, []
    where, used, write = [None] * slots, set(), 0
    while shown < total and len(rows) < 40:
        second = len(rows) + 1
        play = 'save'
        if second > start:
            if tray:
                tray, shown, play = tray - 1, shown + 1, shown + 1
            else:
                play = 'wait'
        if got == total:
            link = 'rest'
        elif not net[(second - 1) % len(net)]:
            link = 'cut'
        elif part == each - 1 and tray == slots:
            link = 'full'
        else:
            part, link = part + 1, 'load'
            if part == each:
                part, link, got, tray = 0, 'down', got + 1, tray + 1
                used.add(write % slots)
                write += 1
        rows.append({'second': second, 'play': play, 'link': link, 'count': tray})
    return {'rows': rows, 'end': len(rows), 'waited': sum(r['play'] == 'wait' for r in rows), 'most': max(r['count'] for r in rows), 'used': len(used)}


def seconds_in(text):
    span = re.fullmatch('第(\\d+)秒到第(\\d+)秒', text)
    return list(range(int(span[1]), int(span[2]) + 1)) if span else [int(n) for n in re.findall('\\d+', text)]


SPAN = '((?:第\\d+秒)(?:(?:到|和)第\\d+秒)?)'


def causes(told, net, slots, start, total=10):
    run, wrong = by_second(net, total, slots, start), []
    rows, saved = run['rows'], run['rows'][start - 1]['count']
    before = rows[:start]
    link = lambda kind, list_=rows: [r['second'] for r in list_ if r['link'] == kind]
    need = lambda good, what: None if good else wrong.append(what)
    for n in re.findall('(\\d+)個位子(?:都|就|已經)*(?:放)?滿', told):
        need(int(n) <= total, '影片只有%d段，不可能放滿%s個位子' % (total, n))
        need(int(n) == slots and run['most'] == slots, '說%s個位子滿了，可是同一時間最多只存了%d段' % (n, run['most']))
    if re.search('再等也存不了更多|再等也放不下更多|已經放滿', told):
        need(run['most'] == slots, '說再等也放不下，可是從來沒有放滿')
        need(not link('cut', before), '開播前有%d秒是斷線，不是放不下' % len(link('cut', before)))
    for text in re.findall(SPAN + '(?:有網路|網路是通的)，可是', told):
        need(seconds_in(text) == link('full'), '說%s有網路卻沒地方放，實際上是%s' % (text, link('full')))
    for n in re.findall('少下載了?(\\d+)段', told):
        need(int(n) == len(link('full')), '說少下載%s段，實際上少了%d段' % (n, len(link('full'))))
    for n in re.findall('第(\\d+)秒開始斷線', told):
        need(rows[int(n) - 1]['link'] == 'cut' and rows[int(n) - 2]['link'] != 'cut', '第%s秒不是開始斷線的那一秒' % n)
    if '斷線' in told or '又斷' in told:
        need(link('cut'), '沒有斷線卻說斷線')
    gap = re.search('(斷線前|開始播的時候)手上(?:有|還是)(\\d+)段，網路(還)?要斷(\\d+)秒，(不夠播|剛好用完)', told)
    if gap:
        first = link('cut')[0] if start < link('cut')[0] else start + 1
        left = [s for s in link('cut') if s >= first]
        need((gap[1] == '斷線前') == (start < link('cut')[0]), '手上有幾段，說的時間點不對')
        need(int(gap[2]) == rows[first - 2]['count'], '說手上有%s段，實際上是%d段' % (gap[2], rows[first - 2]['count']))
        need(int(gap[4]) == len(left), '說斷%s秒，實際上還有%d秒' % (gap[4], len(left)))
        need((gap[5] == '不夠播') == (rows[first - 2]['count'] < len(left)), '夠不夠播說反了')
    elif '不夠播' in told:
        cut = [s for s in link('cut') if s > start]
        run_of = [s for i, s in enumerate(cut) if s - cut[0] == i]
        need(rows[cut[0] - 2]['count'] < len(run_of), '斷%d秒，手上有%d段，斷線的時候是夠播的，是網路回來那一秒才接不上' % (len(run_of), rows[cut[0] - 2]['count']))
    more = re.search('你多等了(\\d+)秒，手上還是(\\d+)段', told)
    if more:
        since = next(r['second'] for r in rows if r['count'] == saved)
        need(int(more[1]) == start - since, '說多等%s秒，實際上多等%d秒' % (more[1], start - since))
        need(int(more[2]) == saved, '說手上%s段，實際上%d段' % (more[2], saved))
    late = re.search('比先等(\\d+)秒晚(\\d+)秒播完', told)
    if late:
        other = by_second(net, total, slots, int(late[1]))
        need(run['end'] - other['end'] == int(late[2]), '說晚%s秒，實際上差%d秒' % (late[2], run['end'] - other['end']))
    if '再久也沒有用' in told:
        fine = [n for n in range(1, 10) if by_second(net, total, slots, n)['waited'] == 0]
        need(not fine, '說等再久也沒有用，可是等%s秒途中就不會轉圈' % fine)
    if saved == rows[start - 2]['count'] if start > 1 else False:
        need(not link('full', before) or re.search('沒地方放|沒有地方放', told), '開播前有%s秒沒地方放，沒有說' % len(link('full', before)))
        need(rows[start - 1]['link'] != 'cut' or '斷' in told, '最後那幾秒是斷線，沒有說')
    return wrong


def causes_together(told, sides):
    wrong = []
    need = lambda good, what: None if good else wrong.append(what)
    if re.search('一直空著|用不到|沒用到', told):
        for side in sides:
            need(side['used'] <= side['most'], '說其他位子空著或用不到，可是前後總共用過%d個位子，同一時間才是最多%d個' % (side['used'], side['most']))
    for n in re.findall('同一時間最多都只存了?(\\d+)段', told):
        need(all(side['most'] == int(n) for side in sides), '同一時間最多幾段說錯了')
    if '空位一直都夠' in told:
        need(not any(r['link'] == 'full' for side in sides for r in side['rows']), '其實有滿過')
    if '也會用完' in told or '遲早' in told or '還是會用完' in told:
        need(re.search('如果|要是|前提', told), '沒有說在什麼情況下才會用完')
    return wrong


CAUSE_NETS = {'什麼時候播': [1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0], '一次斷5秒': [1] * 6 + [0] * 5 + [1] * 4}


def test_causes(browser):
    page = Page(browser, 1280, 720)
    page.run(CLOCK + TRUTH + DESK + REACH)
    page.run("openStation('stream'); SETTLE();")
    wait = "for (let left = value; left > 0;) { const by = left >= 3 && [...document.querySelectorAll('#acts button')].some(node => node.textContent.includes('等3秒')) ? 3 : 1; HIT('等' + by + '秒'); SETTLE(); left -= by; } HIT('現在開始播'); SETTLE();"
    wrong, table = [], []
    for start in range(1, 9):
        page.run("toStep(AT('什麼時候播'), false); SETTLE(); guide.step.live = false; guide.step.begin(); SETTLE();" + wait, start)
        told = said(page)
        table.append(('第5步', 3, start, told))
        wrong += [('第5步', start, told, what) for what in causes(told, CAUSE_NETS['什麼時候播'], 3, start)]
    check('第5步先等1到8秒，播完說的原因每一種都成立（滿了、斷線、少下載幾段、夠不夠播）', not wrong, wrong)
    wrong = []
    page.run("toStep(AT('一次斷5秒')); SETTLE();")
    for slots, text in ((3, '3個就夠'), (6, '換成6個'), (12, '換成12個')):
        page.run('guide.step.choose(); SETTLE(); HIT(value); SETTLE();', text)
        told = said(page)
        table.append(('第8步示範', slots, 6, told))
        wrong += [('示範', slots, 6, told, what) for what in causes(told, CAUSE_NETS['一次斷5秒'], slots, 6)]
        for start in range(1, 10):
            page.run("guide.step.choose(); SETTLE(); HIT(value); SETTLE(); HIT('改等幾秒'); SETTLE();", text)
            page.run(wait, start)
            told = said(page)
            table.append(('第8步', slots, start, told))
            wrong += [(slots, start, told, what) for what in causes(told, CAUSE_NETS['一次斷5秒'], slots, start)]
    check('第8步3種位子數×先等1到9秒，27種播完說的原因每一種都成立，不會把斷線說成放滿', not wrong, wrong)
    wrong = []
    for name, sides in (('位子再多', [by_second(CAUSE_NETS['一次斷5秒'], 10, n, 6) for n in (6, 12)]), ('位子沒用', [by_second([1], 10, n, 2, 2) for n in (3, 12)]), ('先存夠', [by_second([1], 10, 12, n, 2) for n in (2, 11)]), ('如果是直播', [by_second([1], 10, 12, n, 2) for n in (2, 11)])):
        page.run('toStep(AT(value)); SETTLE();', name)
        wrong += [(name, said(page), what) for what in causes_together(said(page), sides)]
    check('第8、9步上下比的時候說的原因成立：分清楚同一時間最多幾段和用過哪些位子，會用完有說在什麼情況下', not wrong, wrong)
    check('第5、8、9步說的原因：沒有程式錯誤', page.errors == [], page.errors)
    page.close()
    if os.environ.get('CAUSES'):
        pathlib.Path(os.environ['CAUSES']).write_text(json.dumps(table, ensure_ascii=False, indent=1), encoding='utf-8')


def test_truth(browser):
    bad, lost, used, hops, missed, brief, looked = [], set(), set(), [], [], [], 0
    general = set(GENERAL.strip().split('\n'))
    for width, height in ((1280, 720), (375, 667), (1024, 576)):
        page = Page(browser, width, height)
        page.run(CLOCK)
        page.run(TRUTH)
        page.run("openStation('stream'); PLAYED();")
        for turn in range(110):
            if page.run(ENDED):
                break
            page.run("""const step = guide.step; if (step.walk) step.walk(); else { const all = [...document.querySelectorAll('#acts button:not([disabled])')]; (all.find(node => node.textContent.includes('在等下一段')) || document.querySelector('#acts .main')).click(); } PLAYED();""")
        for name, way, presses in WAYS:
            stop = page.run("""const [name, presses] = value; const index = guide.steps.findIndex(step => step.name === name); if (index < 0) return '沒有這一步'; toStep(index); PLAYED(); if (guide.step.going) { guide.step.begin(); PLAYED(); }
              for (const text of presses) { const button = text === '重播' ? document.querySelector('#again') : [...document.querySelectorAll('#acts button')].find(node => node.textContent.includes(text) && !node.disabled); if (!button || button.hidden) return '按不到「' + text + '」，現在有' + document.querySelector('#acts').innerText.replace(/\\n/g, '、'); button.click(); PLAYED(); }
              return ''""", [name, presses])
            if stop:
                missed.append((width, name, way, stop))
        bad += [(width, *key.split('｜'), '%.1f秒' % (row['most'] / 30), row['geo']) for key, row in page.run('return [...BAD]') if row['most'] > 3 or '｜桌上｜' in key]
        used |= set(page.run('return [...LOST]'))
        lost = used - general
        hops += [(width, *item) for item in page.run('return [...HOPS]')]
        brief += [(width, text, '停了%.1f秒' % (run / 30)) for text, run in page.run('return [...HINTS]') if run / 30 < len(re.sub('[，。？：「」]', '', text.split('｜')[1])) / 7]
        looked += page.run('return LOOKED')
        page.close()
    check('第4站主線和%d種走法，桌機和手機，每1/30秒看一次（%d次），名牌和下面的字都沒有跟畫面相反' % (len(WAYS), looked), not bad and looked > 5000, bad)
    check('第4站主線以外的走法都走得到', not missed, missed)
    check('第4站的每一句話，不是有規則可以對，就是列在「不是在說現在」的清單裡', not lost, sorted(lost))
    check('「不是在說現在」的清單裡，沒有已經用不到的句子', not general - used, sorted(general - used))
    check('第4站的名牌不會在同一步裡收起來又跑出來', not hops, hops)
    check('第4站動畫途中，下面的每一句都停得夠久，每秒最多要讀7個字（倒帶也算）', not brief, brief)


def on_desk(page, words):
    plates = page.run('return PLATE()')
    return all(word in plates for word in words)


def test_stream_rest(browser):
    page = Page(browser, 1280, 720)
    page.run(CLOCK + TRUTH + DESK)
    page.run("openStation('stream'); SETTLE(); toStep(AT('一次斷5秒')); SETTLE();")
    check('第8步問的是要準備幾個位子：先看到哪5秒會斷線，再選3、6、12個', page.run("return [...document.querySelectorAll('#acts .choice')].map(node => node.textContent)") == ['3個就夠', '換成6個', '換成12個'] and '這次會斷5秒，原本3個位子夠嗎' in said(page) and '第7秒到第11秒' in said(page), said(page))
    plain = {}
    for slots, text in ((3, '3個就夠'), (6, '換成6個'), (12, '換成12個')):
        page.run('guide.step.choose(); SETTLE(); HIT(value); SETTLE();', text)
        want = page.run('const run = simulateBuffer({ net: LONG_CUT, total: 10, slots: value, start: 6 }); return [run.stalls, run.waited, run.end, run.steps.map(step => step.play)]', slots)
        look = page.run("return [TANK().ops.map(step => step.play), TANK().slots, GEO().seats, [...document.querySelectorAll('#acts button')].map(node => node.textContent)]")
        plain[slots] = [said(page), want[:3], look[0] == want[3] and look[1] == slots and look[2] == slots, look[3]]
    check('選好位子就先等6秒播給他看：3個撐不過、6個和12個都撐過去，跟演算法一樣', all(item[2] for item in plain.values()) and '3個位子，先等6秒，途中等了%d秒' % plain[3][1][1] in plain[3][0] and '3個位子都滿了，沒地方放' in plain[3][0] and '手上還是3段' in plain[3][0] and all(plain[n][1] == [0, 0, 16] and '一次都沒有轉圈' in plain[n][0] for n in (6, 12)), plain)
    check('看完預設的結果，還是可以自己改等幾秒、換幾個位子', all('改等幾秒' in item[3] for item in plain.values()) and '換幾個位子' in plain[3][3], plain)
    wrong = []
    for slots, text in ((3, '3個就夠'), (6, '換成6個'), (12, '換成12個')):
        for start in range(1, 10):
            page.run("guide.step.choose(); SETTLE(); HIT(value[0]); SETTLE(); HIT('改等幾秒'); SETTLE(); for (let left = value[1]; left > 0;) { const by = left >= 3 ? 3 : 1; HIT('等' + by + '秒'); SETTLE(); left -= by; }", [text, start])
            told = said(page)
            want = page.run('const all = simulateBuffer({ net: LONG_CUT, total: 10, slots: value[0], start: 20 }).steps[value[1] - 1], run = simulateBuffer({ net: LONG_CUT, total: 10, slots: value[0], start: value[1] }); return [all.count, run.stalls, run.waited, run.end, run.steps.map(step => step.play)]', [slots, start])
            if '過了%d秒，存了%d段' % (start, want[0]) not in told:
                wrong.append((slots, start, told, want[0]))
            page.run("HIT('現在開始播'); SETTLE();")
            told, look = said(page), page.run('return [TANK().ops.map(step => step.play), TANK().slots]')
            good = '一次都沒有轉圈' in told if want[1] == 0 and want[3] == 16 else '第%d秒才播完' % want[3] in told if want[1] == 0 else '等了%d秒' % want[2] in told
            if (slots, start) == (3, 9):
                late = told
            if not good or look != [want[4], slots]:
                wrong.append((slots, start, told, want[:4], look))
    check('3種位子數×自己決定先等1到9秒，27種結果說的都和演算法一樣', not wrong, wrong)
    check('3個位子先等9秒也沒有轉圈的時候，說清楚是更晚開始播換來的，也比較晚播完', '原來3個位子也能不轉圈，只是要更晚開始播' in late and '第10秒才開始' in late and '第19秒才播完' in late, late)
    back = page.run("""guide.step.choose(); SETTLE(); HIT('換成6個'); const held = []; let last = -1; for (let i = 0; i < 1500 && guide.busy; i++) { T1(); if (TANK().at > 11.4 && TANK().at < 11.5 && TANK().at === last) held.push([GEO(), PLATE(), document.querySelector('#say').textContent, TANK().spots.join()]); last = TANK().at; } SETTLE(); return [held.length / 30, held[20]]""")
    check('網路回來的那一秒停下來2秒以上：網路通了、第7段還在下載，這時候播的是先存的最後1段', back[0] > 2 and not back[1][0]['cut'] and back[1][0]['base'] == [7] and back[1][0]['film'] == 6 and back[1][0]['count'] == 0 and '先存的最後1段' in back[1][1] and back[1][2] == '網路回來了，可是第7段還在下載' and back[1][3] == '11', back)
    check('6個位子先等6秒剛好撐過去，說得出5段再加1段是怎麼來的，6段有說是要第7秒開始播才需要', all(word in said(page) for word in ('斷線時用了5段', '第7段還沒下載好', '還要多準備1段', '想在第7秒開始播，又一路播完，這次就得先存6段')) and '這一題需要' not in said(page), said(page))
    page.run(MAIN)
    rows = page.run('return TANK().rows.map(row => [row.steps.map(step => step.play).join(), Math.max(...row.steps.map(step => step.count))])')
    check('6個和12個位子結果一樣：標題就說得出兩排各是幾個位子、第幾秒播完，跟模擬算的一樣，也說最多只用到幾段、快慢不同會變', [page.text('#say')] * 2 == ['6個和12個位子，都在第%d秒播完' % by_second(CAUSE_NETS['一次斷5秒'], 10, slots, 6)['end'] for slots in (6, 12)] and '一樣第7秒開始播' in said(page) and rows[0] == rows[1] and '同一時間最多都只存%d段' % rows[1][1] in said(page) and '快慢不同，需要幾段也會變' in said(page), (said(page), rows))
    page.run(MAIN)
    intro = [said(page), page.run('return PLATE()')]
    slow = page.run("HIT('播播看'); const cut = []; let half = null; for (let i = 0; i < 1500 && guide.busy; i++) { T1(); const g = GEO(); if (g.cut || PLATE().some(text => text.includes('斷')) || document.querySelector('#say').textContent.includes('斷')) cut.push(TANK().at); if (!half && TANK().at > .9) half = [g, PLATE(), TANK().ops[0].link, TANK().ops[0].part]; } SETTLE(); return [cut, half, TANK().ops.filter(step => step.link === 'cut').length]")
    check('第9步從頭到尾網路都是通的，沒有任何一刻畫成斷線，也沒有寫斷線', not slow[0] and slow[2] == 0 and '網路沒斷' in intro[0], (intro, slow[0][:5]))
    check('有網路但是還沒下載完：第1段下載到一半還在底座上，還沒放進暫存區，名牌寫1段要2秒', slow[1][0]['base'] == [1] and slow[1][0]['count'] == 0 and slow[1][2] == 'load' and slow[1][3] == [0, .5] and '下載1段要2秒' in slow[1][1], slow[1])
    check('第9步：很慢的網路，每播一段就要等', '途中轉圈9次，等了9秒，第21秒播完' in said(page), said(page))
    page.run("HIT('不會'); SETTLE();")
    rows = page.run('return TANK().rows.map(row => row.steps.map(step => step.play).join())')
    check('12個位子還是一樣，兩排上面直接寫出轉圈幾次、第幾秒播完，說清楚空位一直都夠，卡住的是下載', '猜對了' in said(page) and rows[0] == rows[1] and '同一時間最多都只存1段' in said(page) and '空位一直都夠，卡住的是下一段還沒下載好' in said(page) and page.run('return [...document.querySelectorAll(".plate.on")].map(node => node.textContent)') == ['3個位子：轉圈9次，第21秒播完', '12個位子：轉圈9次，第21秒播完'], (said(page), page.run('return PLATE()')))
    looked = page.run("toStep(AT('網路很慢'), true); SETTLE(); HIT('直接看'); SETTLE(); return document.querySelector('#say').textContent")
    check('猜過再退回來按「直接看」，不會說猜對了，因為這次沒有猜', looked.startswith('一模一樣'), looked)
    page.run(MAIN)
    ends = page.run('return TANK().rows.map(row => [row.steps.length, row.steps.filter(step => step.play === "wait").length])')
    check('先等11秒，途中不用等，還是第21秒播完，說清楚位子都是12個、其實5個也放得下', ends == [[21, 9], [21, 0]] and '第21秒播完' in said(page) and '只有10段' in said(page) and '5個位子也放得下' in said(page) and '都固定12個' in said(page) and page.run('return PLATE()') == ['先等2秒：轉圈9次，第21秒播完', '先等11秒：轉圈0次，第21秒播完'], (ends, said(page), page.run('return PLATE()')))
    films = page.run('return value.map(([slots, start]) => { const run = simulateBuffer({ net: [1], each: 2, total: 10, slots, start }); return [slots, start, run.stalls, run.waited, run.end]; })', [[3, 2], [12, 2], [3, 11], [4, 11], [5, 11], [12, 11]])
    check('慢速網路六種組合：3格和12格先等2秒都是第21秒，4格以下先等11秒還會轉圈，5格才夠', [row[3:] for row in films] == [[9, 21], [9, 21], [4, 25], [2, 23], [0, 21], [0, 21]], films)
    page.run(MAIN)
    check('分清楚有結尾的影片和直播，說有些播放器會降低畫質，讓要下載的資料變少', '如果直播一直繼續' in said(page) and '前提是下載一直比播放慢' in said(page) and '有些播放器會降低畫質' in said(page) and '資料變少' in said(page), said(page))
    page.run(MAIN)
    first = [said(page), page.run('return PLATE()')]
    page.run("HIT('對照專有名詞'); SETTLE();")
    groups = {}
    for tab in ('兩邊', '中間', '數量', '拿和交', '鎖'):
        page.run('HIT(value); SETTLE();', tab)
        groups[tab] = [said(page), page.run('return PLATE()')]
    words = {'兩邊': ('Producer', 'Consumer'), '中間': ('Bounded Buffer',), '數量': ('empty', 'full'), '拿和交': ('wait()', 'signal()'), '鎖': ('Mutex',)}
    check('第10步才對照名詞：先說生產者消費者，其他的打開才有', '生產者消費者問題（Producer-\u2060Consumer）' in first[0] and not re.search('Producer|Consumer|Bounded|empty|signal', first[0].replace('（Producer-\u2060Consumer）', '') + ''.join(first[1])) and all(all(word in groups[tab][0] for word in words[tab]) for tab in words), (first, groups))
    check('英文名詞一次一組，掛在剛才玩過的那幾樣東西上，同一個畫面最多兩個', all(sum(bool(re.search('[A-Za-z]', text)) for text in item[1]) <= 2 for item in groups.values()) and groups['兩邊'][1] == ['生產者 Producer', '消費者 Consumer'] and groups['數量'][1] == ['空位 empty', '片段 full'], groups)
    check('不用Mutex有說條件：一個放、一個拿，位置分開。改到同一個位置才可能互相蓋掉，加鎖是常見的做法，不說成一定要', all(word in groups['鎖'][0] for word in ('沒有另外加鎖', '一個放、一個拿', '位置分開', '改同一個位置', '可能互相蓋掉', '常見的做法', '第2站的鎖')) and '就要加鎖' not in groups['鎖'][0] and groups['鎖'][1] == ['一個在放', '一個在拿'], groups['鎖'])
    page.run("HIT('回到那支影片'); SETTLE();")
    check('最後回到電腦螢幕上那支影片，順順播完，三種情況各說一句，不說成一定有用', page.run('return app.camera') == 'screen' and '它在等什麼' in said(page) and all(word in said(page) for word in ('可以撐一陣子', '多給位子才可能有用', '降低畫質', '更快下載完')) and not any(word in said(page) for word in ('就撐得過', '才有用')), said(page))
    page.run("HIT('這跟作業系統有什麼關係？'); SETTLE();")
    check('最後連回作業系統：下載和播放各做各的，靠通知互相配合，這是常見的同步問題', all(word in said(page) for word in ('各做各的', '靠通知互相配合', '作業系統裡常見的同步問題')), said(page))
    check('最後可以自己出題、回首頁，沒有還沒做好的入口', page.run("return [...document.querySelectorAll('#acts button')].map(node => node.textContent)") == ['從頭再玩', '回首頁', '自己出題玩'], page.text('#acts'))
    page.run("HIT('自己出題玩'); SETTLE();")
    check('按自己出題，會打開影片緩衝的自由實驗', page.run('return [app.mode, app.station]') == ['lab', 'stream'])
    page.run("openStation('stream'); SETTLE();")
    tap(page, 'stream', 260)
    check('第4站：沒有程式錯誤', page.errors == [], page.errors)
    page.close()


SCENES = ['暫存區空了', '暫存區滿了', '剛好剩一格', '剛好剩一段', '播放在等', '下載在等', '網路斷了', '網路回來', '有網路，但是還沒下載完', '有網路，但是沒有空位', '最後一段下載完', '最後一段播完', '播完了還繼續按', '牌還在原本的人手上', '牌正在翻面', '牌正在移動', '牌到了另一方', '等待解除', '繼續做下去', '重播', '暫停', '倒帶', '動畫中離開', '從別的章節回來', '自由實驗重設', '極端的數字', '手機直的和橫的', '鍵盤操作', '減少動態']
REACH = """window.UNTIL = at => { for (let i = 0; i < 6000 && guide.busy && TANK().at < at - 1e-6; i++) T1(); return NOW(); };
  window.NOW = () => ({ g: GEO(), plates: PLATE(), say: document.querySelector('#say').textContent, note: document.querySelector('#note').textContent, off: [...document.querySelectorAll('#acts button:disabled')].map(node => node.textContent), at: TANK().at });
  window.CLICKS = (...list) => { for (const text of list) { HIT(text); SETTLE(); } return NOW(); };
  window.BEGIN = (name, jump) => { if (app.mode !== 'guide' || app.station !== 'stream') openStation('stream'); toStep(AT(name), Boolean(jump)); SETTLE(); if (guide.step.going) { guide.step.begin(); SETTLE(); } };"""


def test_scenes(browser):
    page = Page(browser, 1280, 720)
    page.run(CLOCK + TRUTH + DESK + REACH)
    page.run("openStation('stream'); SETTLE();")
    reached = []

    def scene(name, act):
        try:
            good, detail = act()
        except Exception as error:
            good, detail = False, '走不到：' + str(error).split('\n')[0]
        reached.append(name)
        check('第4站必要場景：' + name, good, detail)

    def hands(*presses):
        return page.run("BEGIN('換你來等'); guide.step.begin(); SETTLE(); return CLICKS(...value)", list(presses))

    def empty():
        now = hands('播放一段')
        return now['g']['count'] == 0 and not now['g']['spin'] and '暫存區是空的' in now['plates'] and '下一個播' not in now['plates'], now

    def full():
        now = hands('播放一段', '下載一段', '下載一段', '下載一段')
        return now['g']['count'] == 3 and '3個位子都滿了' in now['plates'] and '下載' in now['plates'] and now['g']['goal'] is None and not now['off'], now

    def one_left():
        now = hands('下載一段')
        then = page.run("return CLICKS('下載一段')")
        spot = now['g']['cells'].index(None)
        return now['g']['count'] == 2 and now['g']['goal'] == spot and then['g']['cells'][spot] == max(filter(None, then['g']['cells'])) and then['g']['count'] == 3 and '下載在等' not in then['plates'], (now, then)

    def last_one():
        now = hands()
        then = page.run("return CLICKS('播放一段')")
        return now['g']['count'] == 1 and now['g']['aimed'] and '下一個播' in now['plates'] and then['g']['count'] == 0 and then['g']['film'] == 2 and not then['g']['spin'], (now, then)

    def play_waits():
        now = hands('播放一段', '播放一段')
        return now['g']['spin'] and now['g']['film'] == 2 and '轉圈圈，等第3段' in now['plates'] and now['off'] == ['播放在等'] and '播放只能等' in now['note'], now

    def load_waits():
        now = hands('下載一段', '下載一段', '下載一段', '不行，先等')
        return now['g']['count'] == 3 and now['g']['gate'] == [5] and '下載在等空位' in now['plates'] and '要等' in now['say'], now

    def cut():
        now = page.run("BEGIN('按下去就播'); return CLICKS('按下去就播')")
        return now['g']['cut'] and '斷線了' in now['plates'] and now['g']['begun'] and not now['g']['spin'], now

    def back():
        old = page.run("BEGIN('按下去就播'); CLICKS('按下去就播'); HIT('不會'); return UNTIL(2.6)")
        now = page.run('return UNTIL(3.4)')
        return old['g']['cut'] and '斷線了' in old['plates'] and not now['g']['cut'] and '下載' in now['plates'] and now['g']['spin'] and now['g']['base'] == [3], (old, now)

    def loading():
        now = page.run("BEGIN('網路很慢'); HIT('播播看'); return UNTIL(.9)")
        share = page.run('return TANK().ops[0]')
        return not now['g']['cut'] and now['g']['base'] == [1] and now['g']['count'] == 0 and share['link'] == 'load' and share['part'] == [0, .5] and '下載1段要2秒' in now['plates'], (now, share)

    def no_room():
        now = page.run("BEGIN('什麼時候播'); return CLICKS('先等1秒', '再等1秒', '再等1秒', '再等1秒', '再等1秒')")
        return not now['g']['cut'] and now['g']['count'] == 3 and now['g']['gate'] == [4] and '沒有空位，在等' in now['plates'] and '網路是通的' in now['note'], now

    def all_loaded():
        page.run("BEGIN('按下去就播'); CLICKS('按下去就播'); HIT('不會')")
        now = page.run('return UNTIL(13.05)')
        return not now['g']['base'] and '全部下載好了' in now['plates'] and now['g']['film'] == 9 and not now['g']['end'] and '第11段' not in str(now), now

    def all_played():
        now = page.run("SETTLE(); return NOW()")
        return now['g']['film'] == 10 and now['g']['end'] and not now['g']['spin'] and '播完了' in now['plates'] and '第14秒播完' in now['say'] and '第11段' not in str(now), now

    def beyond():
        hands()
        page.run("for (let i = 0; i < 40 && !TANK().ops.at(-1).ended; i++) { guide.step.press(TANK().ops.at(-1).count ? 'get' : 'put'); SETTLE(); }")
        old = page.run('return NOW()')
        now = page.run("guide.step.press('get'); SETTLE(); guide.step.press('put'); SETTLE(); guide.step.press('get'); SETTLE(); return NOW()")
        return old['g']['end'] and now['g']['end'] and now['g']['film'] == 10 and not now['g']['spin'] and '10段都播完了' in now['say'] and '第11段' not in str(now), (old, now)

    def held():
        now = page.run("BEGIN('牌子'); return CLICKS('先拿一張空位牌', '放進去')")
        return now['g']['D'] and now['g']['E'] == 2 and now['g']['F'] == 0 and now['g']['cells'][0] == 1 and '下載的手上' in now['plates'] and '空位牌2張' in now['plates'], now

    def turning():
        now = page.run("HIT('翻面'); return UNTIL(2.2)")
        turn = page.run("return table.stage.stream.vital.filter(node => node.isGroup).map(node => node.rotation.x)")
        return now['g']['D'] and now['g']['E'] == 2 and now['g']['F'] == 0 and any(.5 < value < 2.7 for value in turn) and '片段牌0張' in now['plates'], (now, turn)

    def moving():
        now = page.run('return UNTIL(2.68)')
        return not now['g']['D'] and now['g']['E'] == 2 and now['g']['F'] == 0 and now['g']['cells'][0] == 1 and '片段牌0張' in now['plates'], now

    def arrived():
        now = page.run('SETTLE(); return NOW()')
        return not now['g']['D'] and now['g']['E'] == 2 and now['g']['F'] == 1 and '片段牌1張' in now['plates'], now

    def released():
        old = page.run("BEGIN('牌拿光了'); return CLICKS('3段', '播放拿走一段')")
        page.run("HIT('把牌交出去'); UNTIL(18.99)")
        now = page.run('for (let i = 0; i < 3; i++) T1(); return NOW()')
        return old['g']['waitD'] and not old['g']['D'] and old['g']['count'] == 2 and not now['g']['waitD'] and now['g']['D'] and now['g']['count'] == 2 and '拿到空位牌了，現在可以繼續' in now['plates'], (old, now)

    def goes_on():
        now = page.run('SETTLE(); return NOW()')
        return now['g']['cells'] == [4, 5, 3] and now['g']['F'] == 3 and not now['g']['D'] and '下載就可以繼續了' in now['say'], now

    def replay():
        old = page.run("BEGIN('按下去就播', true); return NOW()")
        now = page.run("document.querySelector('#again').click(); const seen = FOLLOW(() => Math.round(TANK().at)); return [seen, NOW()]")
        return min(now[0]) == 0 and now[0][-1] == 14 and now[1] == old, (old, now)

    def pause():
        got = page.run("""document.querySelector('#again').click(); for (let i = 0; i < 900 && !(TANK().at > 5 && guide.reel && guide.reel.to > TANK().at); i++) T1(); document.querySelector('#again').click(); const old = NOW(); for (let i = 0; i < 60; i++) T1(); const now = NOW(), name = document.querySelector('#again').textContent; document.querySelector('#again').click(); for (let i = 0; i < 30; i++) T1(); return [JSON.stringify(old) === JSON.stringify(now), name, old.at, TANK().at, old.plates]""")
        page.run('SETTLE()')
        return got[0] and got[1] == '繼續' and got[3] > got[2] > 5 and len(got[4]) == 2, got

    def rewind():
        got = page.run("""document.querySelector('#again').click(); for (let i = 0; i < 60 && !guide.reel; i++) T1(); const seen = []; for (let i = 0; i < 300 && guide.reel && guide.reel.home; i++) { T1(); seen.push([TANK().at, PLATE().length]); } const start = NOW(); SETTLE(); return [seen.every((item, i) => !i || item[0] <= seen[i - 1][0]), Math.max(...seen.slice(0, -1).map(item => item[1])), start.at, start.g.count, NOW().at]""")
        return got == [True, 0, 0, 0, 14], got

    def leave():
        got = page.run("""BEGIN('按下去就播'); CLICKS('按下去就播'); HIT('會'); for (let i = 0; i < 60; i++) T1(); const busy = guide.busy; goHome(); STEP(1.5); const at = TANK().at; STEP(2); return [busy, app.mode, guide.tweens.length, Boolean(guide.reel), document.querySelectorAll('.plate').length, TANK().at === at, guide.dims.length]""")
        return got == [True, 'home', 0, False, 0, True, 0] and page.errors == [], got

    def return_here():
        got = page.run("""openStation('stream'); SETTLE(); BEGIN('什麼時候播'); CLICKS('先等1秒', '再等1秒'); openStation('page'); SETTLE(); const away = [app.station, guide.step.name]; openStation('stream'); SETTLE(); const now = NOW(); return [away, guide.step.name, now.say, now.g.count, [...document.querySelectorAll('#acts button')].map(node => node.textContent), document.querySelectorAll('.plate').length === guide.labels.length]""")
        return got[0][0] == 'page' and got[1] == '什麼時候播' and '先等幾秒再播' in got[2] and got[3] == 0 and got[4][0] == '先等1秒' and got[5], got

    def reset():
        got = page.run("""openLab('stream'); const lab = labs.stream, pick = document.querySelector('#lab-stream select[aria-label=換一題]'); pick.value = String(BUFFER_EXAMPLES.findIndex(item => item.each)); pick.dispatchEvent(new Event('change')); const slow = [lab.state.each, lab.state.other !== null, lab.results()[0].end]; lab.go(9); pick.value = '0'; pick.dispatchEvent(new Event('change'));
          return [slow, lab.state.at, lab.state.begun, lab.state.each, lab.state.other, lab.results()[0].end, document.querySelector('#lab-stream .say').innerText]""")
        return got[:6] == [[2, True, 21], 0, False, 1, None, 14] and '途中會轉圈幾次' in got[6], got

    def extreme():
        got = page.run("""const out = []; for (const net of [[0], [1], [1, 0], Array(20).fill(0), Array(20).fill(1)]) for (const each of [1, 5]) for (const total of [1, 12]) for (const slots of [1, 12]) for (const start of [1, 20]) { labs.stream.load({ net: net, each: each, total: total, slots: slots, start: start }); labs.stream.go(99); const run = labs.stream.results()[0], text = document.querySelector('#lab-stream .show').innerText; if (run.end > 40 || labs.stream.state.at !== run.end || /undefined|null|NaN|Infinity|第0段/.test(text) || text.includes('等第' + (total + 1) + '段') || (net.every(bit => !bit) && !text.includes('永遠播不完'))) out.push([net.length, each, total, slots, start, run.end, text.slice(0, 60)]); } return out""")
        return got == [], got

    def phones():
        out = []
        for size in ((375, 667), (667, 375)):
            other = Page(browser, *size)
            other.run(CLOCK + TRUTH + DESK + REACH)
            other.run("openStation('stream'); SETTLE(); BEGIN('牌拿光了'); CLICKS('3段', '播放拿走一段');")
            for turned in (False, True):
                if turned:
                    other.page.set_viewport_size({'width': size[1], 'height': size[0]})
                    other.page.wait_for_timeout(150)
                    other.run('layout(); app.scene.setRegion(sceneArea(), true); STEP(1);')
                now = other.run("return [NOW(), [...document.querySelectorAll('.plate.on:not(.aside)')].map(node => node.getBoundingClientRect()).filter(box => box.left < 0 || box.right > innerWidth || box.bottom > document.querySelector('#guide').getBoundingClientRect().top + 1).length, document.documentElement.scrollWidth <= innerWidth]")
                if not (now[0]['g']['waitD'] and '下載在等空位牌' in now[0]['plates'] and '播放的手上' in now[0]['plates'] and now[1] == 0 and now[2]) or other.errors:
                    out.append((size, turned, now, other.errors))
            other.close()
        return out == [], out

    def keys():
        page.run("openStation('stream'); SETTLE(); BEGIN('換你來等'); guide.step.begin(); SETTLE(); [...document.querySelectorAll('#acts button')].find(node => node.textContent === '播放一段').focus();")
        seen = []
        for key in ['Enter'] * 10:
            page.page.keyboard.press(key)
            page.run('SETTLE();')
            seen.append(page.run("return [document.activeElement.textContent, document.querySelector('#say').textContent]"))
        done = '空了，播放要等' in seen[-1][1]
        page.run("BEGIN('按下去就播', true); document.querySelector('.plate.tip').focus();")
        for key in ('ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft'):
            page.page.keyboard.press(key)
            page.run('STEP(1);')
        second = page.text('#say')
        page.page.keyboard.press('Escape')
        page.run('STEP(1);')
        return done and second.startswith('第3秒') and page.run('return app.mode') == 'home', (seen, second, page.run('return app.mode'))

    def calm():
        quiet = Page(browser, 1280, 720, reduced_motion='reduce')
        quiet.run(CLOCK + TRUTH + DESK + REACH)
        quiet.run("openStation('stream'); STEP(.1);")
        got = quiet.run("""toStep(AT('按下去就播')); STEP(.1); HIT('按下去就播'); STEP(.1); const ask = [guide.busy, NOW()]; HIT('會'); STEP(.1); const end = [guide.busy, guide.tweens.length, NOW()]; toStep(AT('牌拿光了')); STEP(.1); HIT('3段'); STEP(.1); HIT('播放拿走'); STEP(.1); HIT('把牌交出去'); STEP(.1); return [ask, end, [guide.busy, NOW()]]""")
        errors = quiet.errors
        quiet.close()
        return not got[0][0] and '影片會馬上停嗎' in got[0][1]['say'] and got[1][:2] == [False, 0] and '第14秒播完' in got[1][2]['say'] and got[1][2]['g']['film'] == 10 and not got[2][0] and got[2][1]['g']['cells'] == [4, 5, 3] and errors == [], (got, errors)

    acts = [empty, full, one_left, last_one, play_waits, load_waits, cut, back, loading, no_room, all_loaded, all_played, beyond, held, turning, moving, arrived, released, goes_on, replay, pause, rewind, leave, return_here, reset, extreme, phones, keys, calm]
    for name, act in zip(SCENES, acts):
        scene(name, act)
    missed = [name for name in SCENES if name not in reached]
    check('第4站%d種必要場景都走到了，沒有漏掉的' % len(SCENES), not missed and len(acts) == len(SCENES), missed or (len(acts), len(SCENES)))
    check('第4站必要場景：沒有程式錯誤', page.errors == [], page.errors)
    page.close()


def test_steady(browser):
    jumps, small, bad, count = [], [], [], 0
    for width, height in ((375, 667), (390, 844), (360, 640), (320, 568), (430, 932), (667, 375), (844, 390), (768, 1024), (1280, 720), (1366, 650)):
        page = Page(browser, width, height)
        page.run(CLOCK + TRUTH)
        page.run("window.TALL = () => document.querySelector('#guide').offsetHeight; openStation('stream'); SETTLE();")
        steps = [('主線', '', None)] * 60 + [('自己按', "toStep(AT('牌拿光了')); SETTLE(); HIT('我自己按按看'); SETTLE();", text) for text in ['下載一段'] * 4 + ['播放一段']]
        for way, first, text in steps:
            if way == '主線' and page.run(ENDED):
                continue
            if first and text == '下載一段' and page.run("return ![...document.querySelectorAll('#acts button')].some(node => node.textContent === '下載一段')"):
                page.run(first)
            got = page.run("""const name = guide.step.name; if (value) HIT(value); else if (guide.step.walk) guide.step.walk(); else { const all = [...document.querySelectorAll('#acts button:not([disabled])')]; (all.find(node => node.textContent.includes('在等下一段')) || document.querySelector('#acts .main')).click(); }
              if (!guide.busy) { SETTLE(); return null; } const from = guide.step.name; T1(); T1(); const list = [TALL()]; for (let i = 0; i < 4000 && guide.busy; i++) { T1(); list.push(TALL()); } SETTLE(); list.push(TALL()); return [from, list, document.querySelector('#say').textContent, (innerHeight - TALL()) / innerHeight]""", text)
            if page.run("return app.camera !== 'screen' && table.state.mat > .99"):
                spot = page.run('return guide.step.name') + '，' + page.text('#say')
                bad += page.run(BOXES, spot) + page.run(EDGES, spot)
            if not got:
                continue
            count += 1
            tall, late = got[1], got[1][30:] or got[1][-1:]
            if any(not -1 <= b - a <= 9 for a, b in zip(tall, tall[1:])) or max(late) - min(late) > 1:
                jumps.append(('%d×%d' % (width, height), way, got[0], [n for i, n in enumerate(tall) if i == 0 or n != tall[i - 1]], got[2]))
            if got[3] < (.42 if height < 600 else .5):
                small.append(('%d×%d' % (width, height), *got[:3], '桌子只剩%d%%' % (got[3] * 100)))
        page.close()
    check('第4站換段落的時候說明卡在1秒內慢慢換一次高度，之後到播完都不變，桌子不會上下跳（10種畫面大小，%d段動畫）' % count, not jumps and count > 200, jumps)
    check('第4站每一次停下來，名牌沒有重疊、沒有跑出去，桌上的東西也沒有被說明卡或標題列擋住（10種畫面大小）', not bad, bad)
    check('說明卡不會高到把桌子壓得太小：直的至少留一半給桌子，橫放的小手機至少四成', not small, small)


def test_ruler(browser):
    broken = {name: [] for name in ('有這一句', '字沒有寫錯', '沒有被切掉', '沒有被按鈕或別的東西蓋住', '看得出尺可以點', '點了真的看到那一秒', '手機上「逐秒看」的左右按鈕夠大、一秒一秒都走得到')}
    want = model_film([1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0], 10, 3, 1)['rows']
    for width, height in ((1280, 720), (375, 667), (390, 844), (360, 640), (320, 568), (844, 390), (667, 375)):
        page = Page(browser, width, height, has_touch=width < 1000)
        size = '%d×%d' % (width, height)
        page.run(CLOCK + TRUTH + DESK)
        page.run("openStation('stream'); SETTLE(); toStep(AT('按下去就播'), true); SETTLE();")
        page.page.wait_for_timeout(900)
        small = page.run('return narrow() || short()')
        words = '逐秒看' if small else '點下面任一秒，看看當時發生了什麼'
        tip = page.run("""const small = narrow() || short(), node = document.querySelector(small ? '#acts .secs span' : '.plate.tip.on:not(.aside)'); if (!node) return null; const text = node.textContent, from = 0;
          const range = document.createRange(), box = (small ? document.querySelector('#guide') : document.body).getBoundingClientRect(); range.setStart(node.firstChild, from); range.setEnd(node.firstChild, text.length); const lines = [...range.getClientRects()];
          return { text: text.slice(from), cut: lines.some(line => line.left < box.left || line.right > box.right || line.top < box.top || line.bottom > Math.min(box.bottom, innerHeight)) || node.scrollWidth > node.clientWidth + 1, over: lines.flatMap(line => [.1, .5, .9].map(part => document.elementFromPoint(line.left + line.width * part, (line.top + line.bottom) / 2))).filter(top => !top || !(node.contains(top) || top.contains(node))).map(top => top && top.outerHTML.slice(0, 60)), dim: getComputedStyle(node).opacity }""")
        if not tip:
            broken['有這一句'].append((size, page.text('#note')))
            page.close()
            continue
        if tip['text'] != words:
            broken['字沒有寫錯'].append((size, tip['text']))
        if tip['cut']:
            broken['沒有被切掉'].append((size, tip))
        if tip['over'] or tip['dim'] != '1':
            broken['沒有被按鈕或別的東西蓋住'].append((size, tip))
        rings = page.run("""const stream = table.stage.stream, shown = stream.group.children.filter(node => node.visible && node.isMesh && node.geometry.parameters && node.geometry.parameters.width === 2.5).length;
          const box = second => { const at = app.scene.anchor('@sec' + second), low = app.scene.anchor('@link' + second), next = app.scene.anchor('@sec' + (second % 8 === 7 ? second - 1 : second + 1)); return [Math.abs(next.x - at.x), Math.abs(low.y - at.y)]; };
          return [shown, TANK().spots.join(), Array.from({ length: 14 }, (_, i) => box(i)).map(item => Math.min(...item))]""")
        if rings[0] != 2 or rings[1] != '3,10' or min(rings[2]) < (18 if (width, height) == (667, 375) else 24):
            broken['看得出尺可以點'].append((size, rings))
        if min(rings[2]) < 24:
            limit('667×375這種橫放的小手機，尺上一秒不到24像素寬，直接點要點準一點，不然用「逐秒看」的左右按鈕', '一秒%.1f像素寬' % min(rings[2]))
        if not small:
            page.run("const at = app.scene.anchor('@sec5'); document.querySelector('#c').dispatchEvent(new PointerEvent('pointermove', { clientX: at.x, clientY: at.y + 14, bubbles: true })); STEP(.1);")
            if page.run("return document.querySelector('#c').style.cursor") != 'pointer':
                broken['看得出尺可以點'].append((size, '滑鼠移過去沒有變成手指'))
        def fits(second):
            told, g = said(page), page.run('return GEO()')
            play, down, count = want[2][second], want[1][second], int(want[3][second])
            screen = '還沒開始播，先存著' if play == '先等' else '在轉圈，等第' if play == '在等' else '播第%s段' % play
            net = '網路斷了，沒有下載' if want[0][second] == '斷' and down != '好了' else '10段都下載好了' if down == '好了' else '下載第%s段' % down
            good = told.startswith('第%d秒：' % (second + 1)) and screen in told and net in told and ('暫存區有%d段' % count if count else '暫存區是空的') in told
            seen = g['count'] == count and g['spin'] == (play == '在等') and g['begun'] == (play != '先等') and (not play.isdigit() or g['film'] == int(play))
            return None if good and seen else (size, second + 1, told, g, (play, down, count))
        if small:
            boxes = page.run("return [...document.querySelectorAll('#acts .secs button')].map(node => { const box = node.getBoundingClientRect(), top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2); return [node.getAttribute('aria-label'), box.width, box.height, node.contains(top), box.bottom <= innerHeight && box.right <= innerWidth]; })")
            if [box[0] for box in boxes] != ['上一秒', '下一秒'] or min(box[1] for box in boxes) < 40 or min(box[2] for box in boxes) < 36 or not all(box[3] and box[4] for box in boxes):
                broken['手機上「逐秒看」的左右按鈕夠大、一秒一秒都走得到'].append((size, boxes))
            for second in list(range(14)) + [13, 12]:
                page.page.locator('#acts .secs button').nth(0 if second == 12 and page.run('return TANK().at') == 14 else 1).tap()
                page.run('SETTLE();')
                bad = fits(second)
                if bad:
                    broken['手機上「逐秒看」的左右按鈕夠大、一秒一秒都走得到'].append(bad)
        for second in range(14):
            at = page.run("SETTLE(); const at = app.scene.anchor('@sec' + value), low = app.scene.anchor('@link' + value); return [at.x, at.y + (low.y - at.y) * .4]", second)
            (page.page.touchscreen.tap if width < 1000 else page.page.mouse.click)(*at)
            page.run('SETTLE();')
            bad = fits(second)
            if bad:
                broken['點了真的看到那一秒'].append(bad)
        page.close()
    for name, list_ in broken.items():
        check('時間尺的提示，7種畫面大小：' + name, not list_, list_)


def test_stream_lab(browser):
    page = Page(browser, 1366, 768, '?lab=stream')
    answers = json.loads((HERE / 'fixtures.json').read_text(encoding='utf-8'))
    films = [(bits, total, slots, start, 1) for bits, total, slots, start, _ in answers['films'][:160]] + [tuple(item[:5]) for item in answers['slow'][:160]]
    say = lambda: page.text('#lab-stream .say')
    READ = """labs.stream.load(value); labs.stream.go(99);
      return [[...document.querySelectorAll('#lab-stream .flow tbody tr')].map(row => [...row.querySelectorAll('td:not(.none)')].map(cell => cell.textContent)), document.querySelector('#lab-stream .say').innerText];"""
    wrong = []
    for number, (bits, total, slots, start, each) in enumerate(films):
        net = [int(bit) for bit in bits]
        rows, told = page.run(READ, {'net': net, 'total': total, 'slots': slots, 'start': start, 'each': each})
        want = model_film(net, total, slots, start, each)
        if rows != want['rows'] or not told_right(told, want):
            wrong.append((number, bits, total, slots, start, each, told, rows[1:3], want['rows'][1:3]))
    slowest = sorted({item[4] for item in films})
    check('320題隨機設定（一半是每段要下載1到5秒）：表格每一格和結尾說的次數、秒數，都和另一套獨立寫的Python一樣', not wrong and slowest == [1, 2, 3, 4, 5], wrong or slowest)

    extreme = {}
    cases = {'完全沒有網路': dict(net=[0] * 14, total=10, slots=3, start=1), '網路一直都通': dict(net=[1], total=12, slots=3, start=1), '只剩最後一段': dict(net=[1, 0, 0], total=1, slots=1, start=1), '只有1個位子': dict(net=[1, 1, 0], total=10, slots=1, start=1),
             '位子比影片多': dict(net=[1, 0], total=3, slots=12, start=2), '連續斷很多秒': dict(net=[1] + [0] * 19, total=2, slots=3, start=1), '存得比下載完還久': dict(net=[1], total=4, slots=12, start=20), '一直等到超過40秒': dict(net=[1] + [0] * 19, total=12, slots=12, start=20), '時間表走完再重來': dict(net=[1, 1, 0], total=12, slots=3, start=2),
             '每段要下載5秒': dict(net=[1], total=6, slots=3, start=1, each=5), '下載到一半一直斷線': dict(net=[1, 0], total=4, slots=2, start=3, each=3)}
    for name, setup in cases.items():
        page.run('labs.stream.load(value); labs.stream.go(0);', setup)
        page.page.click('#lab-stream .play')
        ticks = page.run('let n = 0; while (labs.stream.state.playing && n < 2000) { labs.stream.tick(500); n++; } return n')
        extreme[name] = [say(), ticks, page.run('return [labs.stream.state.at, labs.stream.results()[0].end, labs.stream.state.playing]')]
    check('11種極端設定按播放都會自己停下來，停在最後一秒', all(item[1] < 2000 and item[2][0] == item[2][1] and item[2][2] is False for item in extreme.values()), extreme)
    check('沒有網路說播不完、太久說只算到第40秒、其他都說得出第幾秒播完', '永遠播不完' in extreme['完全沒有網路'][0] and '40秒' in extreme['一直等到超過40秒'][0] and '沒播完' in page.run("labs.stream.load({ net: [1].concat(Array(19).fill(0)), total: 12, slots: 12, start: 20 }); labs.stream.go(99); return document.querySelector('#lab-stream .facts').innerText") and all('秒播完' in extreme[name][0] for name in cases if name not in ('完全沒有網路', '一直等到超過40秒')), extreme)
    bad = page.run("""const out = []; for (const [name, setup] of Object.entries(value)) { labs.stream.load(setup); for (let at = 0; at <= 41; at++) { labs.stream.go(at); const text = document.querySelector('#lab-stream .show').innerText; if (/undefined|null|NaN|Infinity|第0段/.test(text) || new RegExp('等第' + (setup.total + 1) + '段').test(text)) out.push([name, at, text.slice(0, 80)]); } } return out""", cases)
    check('每一秒的說明都沒有怪字，也不會等不存在的下一段', not bad, bad)

    page.run("labs.stream.load({ net: [1, 0], total: 10, slots: 3, start: 1, other: { slots: 12, start: 10 } }); labs.stream.go(99);")
    before = [page.run("return [...document.querySelectorAll('#lab-stream .flow .chart-name > b')].map(node => node.textContent)"), say()]
    page.page.click('#lab-stream .bench >> text=兩組對調')
    page.run('labs.stream.go(99)')
    after = [page.run("return [...document.querySelectorAll('#lab-stream .flow .chart-name > b')].map(node => node.textContent)"), say()]
    check('兩組可以比較，也可以對調', before[0] == ['3個位子，先等1秒', '12個位子，先等10秒'] and after[0] == before[0][::-1] and '上面途中轉圈9次' in before[1] and '下面途中轉圈9次' in after[1], (before, after))
    same = page.run("labs.stream.load({ net: LONG_CUT.slice(), total: 10, slots: 6, start: 6, other: { slots: 12, start: 6 } }); labs.stream.go(99); return document.querySelector('#lab-stream .say').innerText")
    check('兩組結果一樣，會直接說一模一樣', '兩組一模一樣' in same, same)

    page.run("labs.stream.load({ net: FILM_NET.slice(), total: 10, slots: 3, start: 4 }); labs.stream.go(9);")
    page.page.click('#lab-stream .bits button >> nth=2')
    changed = page.run('return [labs.stream.state.net[2], labs.stream.state.at, labs.stream.state.begun, document.activeElement.getAttribute("aria-label"), labs.stream.state.example]')
    check('播到一半改網路，會從頭開始，不會留著舊的結果，鍵盤位置也不會跑掉', changed == [1, 0, False, '第3秒，通', -1], changed)
    page.page.click('#lab-stream .bench >> text=全部斷線')
    off = page.run('return labs.stream.state.net.every(bit => bit === 0)')
    clipped = []
    for label, name, most in (('影片有幾段', 'total', 12), ('1段要下載幾秒', 'each', 5), ('暫存區幾個位子', 'slots', 12), ('先等幾秒再播', 'start', 20)):
        for value, want in (('0', 1), ('-5', 1), ('999', most), ('abc', 1), ('2', 2)):
            page.run("const node = document.querySelector('#lab-stream input[aria-label=\"' + value[0] + '\"]'); node.value = value[1]; node.dispatchEvent(new Event('change'))", [label, value])
            clipped.append(page.run('return labs.stream.state[value]', name) == want)
    check('數字只能在範圍裡，打錯會改成最接近的', off and all(clipped), clipped)
    page.run("const node = document.querySelector('#lab-stream input[aria-label=網路時間表有幾秒]'); for (const text of ['99', '1', '20']) { node.value = text; node.dispatchEvent(new Event('change')); }")
    check('時間表長度1到20秒，加長的部分是通的', page.run('return [labs.stream.state.net.length, labs.stream.state.net[19]]') == [20, 1])

    slow = page.run('''const pick = name => { const i = BUFFER_EXAMPLES.findIndex(item => item.name === name), node = document.querySelector('#lab-stream select[aria-label=換一題]'); node.value = String(i); node.dispatchEvent(new Event('change')); labs.stream.go(99); return [labs.stream.state.each, labs.stream.state.net.join(''), labs.stream.results().filter(Boolean).map(run => [run.waited, run.end]), document.querySelector('#lab-stream .show').innerText.includes('斷')]; };
      return [pick('網路很慢'), pick('一下通一下斷'), pick('按下去就播')];''')
    check('範例「網路很慢」是一直有網路、1段要下載2秒，表格裡沒有斷線；「一下通一下斷」另外一題；換回別題會變回1段1秒', slow[0] == [2, '1', [[9, 21], [9, 21]], False] and slow[1] == [1, '10', [[9, 20], [9, 20]], True] and slow[2][0] == 1, slow)
    page.page.select_option('#lab-stream select[aria-label=換一題]', str(page.run("return BUFFER_EXAMPLES.findIndex(item => item.name.includes('小挑戰'))")))
    page.page.click('#lab-stream .sum .link')
    best = page.run("""const s = labs.stream.state, list = []; for (let slots = 1; slots <= 12; slots++) for (let start = 1; start <= 20; start++) { const run = simulateBuffer({ net: s.net, total: s.total, slots, start }); if (run.finished && !run.stalls) list.push([run.end, slots, start]); } list.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]); return [list[0], document.querySelector('#lab-stream .curve').innerText]""")
    check('小挑戰的答案：最少幾個位子、先等幾秒，是把240種都算過的', '%d個位子，先等%d秒' % (best[0][1], best[0][2]) in best[1], best)
    luck = []
    for _ in range(12):
        page.page.click('#lab-stream .bench >> text=隨機出一題')
        luck.append(page.run('return labs.stream.results()[0].stalls >= 2 && labs.stream.results()[0].finished && leastStart(labs.stream.state.net, 10, 4) !== null'))
    check('隨機出題一定會轉圈，也一定有辦法不轉', all(luck), luck)

    lost = []
    for setup in ({'net': [1, 0, 1, 1], 'each': 1, 'total': 7, 'slots': 5, 'start': 3, 'other': {'slots': 1, 'start': 20}, 'curve': True}, {'net': [0], 'each': 1, 'total': 1, 'slots': 1, 'start': 1, 'other': None, 'curve': False}, {'net': [1] * 20, 'each': 5, 'total': 12, 'slots': 12, 'start': 20, 'other': None, 'curve': False}):
        page.run("openLab('stream'); labs.stream.load(value); labs.stream.go(5);", setup)
        page.page.reload()
        page.page.wait_for_function('window.READY === true')
        now = page.run('const { net, each, total, slots, start, other, curve } = labs.stream.state; return { net, each, total, slots, start, other, curve }')
        if now != setup:
            lost.append((setup, now))
    check('影片緩衝重新整理之後，題目和設定都還在', not lost, lost)
    broken = []
    for query in ('net=abc', 'net=', 'net=12&total=3&slots=3&start=1', 'net=' + '1' * 21 + '&total=3&slots=3&start=1', 'net=10&total=0&slots=3&start=1', 'net=10&total=13&slots=3&start=1', 'net=10&total=3&slots=99999999999&start=1', 'net=10&total=3&slots=3&start=-1', 'net=10&total=3&slots=3&start=1e3', 'net=10&total=3', 'net=%3Cscript%3E&total=3&slots=3&start=1', 'net=10&each=0&total=3&slots=3&start=1', 'net=10&each=6&total=3&slots=3&start=1', 'net=10&each=x&total=3&slots=3&start=1', 'net=10&each=&total=3&slots=3&start=1'):
        page.page.goto(URL + '?lab=stream&' + query)
        page.page.wait_for_function('window.READY === true')
        if page.run('return [labs.stream.state.example, labs.stream.state.net.join("")]') != [0, '11011111100110']:
            broken.append((query, page.run('return labs.stream.state')))
    for query in ('vs=0-3', 'vs=13-3', 'vs=3', 'vs=a-b', 'vs=3-21'):
        page.page.goto(URL + '?lab=stream&net=10&total=3&slots=3&start=1&' + query)
        page.page.wait_for_function('window.READY === true')
        if page.run('return [labs.stream.state.other, labs.stream.state.total]') != [None, 3]:
            broken.append((query, page.run('return labs.stream.state')))
    check('20種被改壞的網址都打得開，壞的部分不採用，回到第一題或拿掉比較', not broken and page.errors == [] and page.outside == [], (broken, page.errors, page.outside))
    old = []
    for query, want in (('net=10&total=10&slots=3&start=1&vs=12-1', [1, [[9, 20], [9, 20]]]), ('net=11011111100110&total=10&slots=3&start=4', [1, [[0, 14]]]), ('net=1&each=2&total=10&slots=5&start=11', [2, [[0, 21]]])):
        page.page.goto(URL + '?lab=stream&' + query)
        page.page.wait_for_function('window.READY === true')
        got = page.run('return [labs.stream.state.each, labs.stream.results().filter(Boolean).map(run => [run.waited, run.end]), labs.stream.address()]')
        if got[:2] != want or got[2] != '?lab=stream&' + query:
            old.append((query, got))
    check('以前的網址沒有寫1段要下載幾秒，結果跟以前一樣，網址也不會多出東西', not old, old)
    page.close()

    cut = []
    for width, height in ((1280, 720), (1366, 768), (1920, 1080), (390, 844), (375, 667), (320, 568), (844, 390), (667, 375), (768, 1024)):
        page = Page(browser, width, height, '?lab=stream')
        for script, name in (("labs.stream.load({ net: [1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0], each: 5, total: 12, slots: 12, start: 20, other: { slots: 1, start: 1 }, curve: true }); labs.stream.go(33);", '最長最多'), ("labs.stream.load({ net: [1], total: 1, slots: 1, start: 1 }); labs.stream.go(2);", '最短最少')):
            page.run(script)
            state = page.run("""const lab = document.querySelector('.lab-page:not([hidden])'), show = lab.querySelector('.show'), play = lab.querySelector('.play').getBoundingClientRect(), head = document.querySelector('header'), now = lab.querySelector('thead .now'), box = now && now.getBoundingClientRect();
              return [document.documentElement.scrollWidth <= innerWidth, show.scrollWidth - show.clientWidth <= 1, play.top < innerHeight && play.bottom <= innerHeight + 1, head.scrollWidth <= innerWidth, !box || (box.left >= 0 && box.right <= innerWidth + 1)]""")
            if not all(state):
                cut.append((width, height, name, state))
        if width < 760:
            page.page.click('#lab-stream .brief')
            small = page.run("return [...document.querySelectorAll('#lab-stream .bench button, #lab-stream .bench select')].filter(node => node.offsetParent && !node.closest('.rights')).map(node => { const box = node.getBoundingClientRect(); return [node.textContent.slice(0, 6), Math.round(box.width), Math.round(box.height), box.right <= innerWidth]; }).filter(item => item[1] < 27 || item[2] < 27 || !item[3])")
            if small:
                cut.append((width, height, '按鈕太小或跑出去', small))
        page.close()
    check('第4站自由實驗，9種畫面大小都不會左右捲動，播放按鈕和現在那一秒都看得到', not cut, cut)


def model_film(net, total, slots, start, each=1):
    ready = 0
    tray, rows, got, shown, waits, waited, before, lost = [], [[], [], [], [], []], 0, 0, 0, 0, '', 0
    limit = min(40, max(len(net), start + 1)) if not any(net) else 40
    while shown < total and len(rows[0]) < limit:
        now = len(rows[0])
        if now < start:
            play = '先等'
        elif tray:
            play = str(tray.pop(0))
            shown += 1
        else:
            play = '在等'
            waited += 1
            waits += before != '在等'
        bit = net[now % len(net)]
        if got == total:
            down = '好了'
        elif not bit:
            down = ''
        elif ready == each - 1 and len(tray) == slots:
            down = '滿'
            lost += 1
        elif ready < each - 1:
            ready += 1
            down = '%d…' % (got + 1)
        else:
            ready = 0
            got += 1
            tray.append(got)
            down = str(got)
        before = play
        for row, cell in zip(rows, ('通' if bit else '斷', down, play, str(len(tray)), str(slots - len(tray)))):
            row.append(cell)
    return {'rows': rows, 'stalls': waits, 'waited': waited, 'end': len(rows[0]), 'done': shown == total, 'dead': not any(net), 'start': start, 'lost': lost}


def told_right(told, want):
    if want['dead']:
        return '永遠播不完' in told and '第%d秒' % want['end'] in told
    if not want['done']:
        return '過了40秒還沒播完' in told and '途中轉圈%d次，等了%d秒' % (want['stalls'], want['waited']) in told
    return '途中轉圈%d次，第%d秒播完' % (want['stalls'], want['end']) in told and '開始播之前等%d秒，途中等%d秒，加起來等%d秒' % (want['start'], want['waited'], want['start'] + want['waited']) in told and ('有%d秒網路是通的' % want['lost'] in told) == (want['lost'] > 0)


def test_chapters(browser):
    wrong = []
    for width, height in ((1280, 720), (800, 600), (390, 844), (320, 568), (844, 390)):
        page = Page(browser, width, height)
        page.run(CLOCK)
        page.run("openStation('cpu'); SETTLE();")
        for number, want in (('0+', ['open', '打開播放器']), ('1+', ['cpu', '可能一直輪不到']), ('2+', ['lock']), ('4', ['stream'])):
            page.page.click('#chapters')
            row = page.run("const node = document.querySelector('#map [data-chapter=\"' + value + '\"]'), box = node.getBoundingClientRect(), low = document.querySelector('#map').getBoundingClientRect(); return [node.innerText.replace(/\\s+/g, ' '), box.height, box.left >= 0 && box.right <= innerWidth && low.bottom <= innerHeight]", number)
            page.page.click('#map [data-chapter="%s"]' % number)
            page.run('SETTLE();')
            got = page.run("return [app.station, guide.step.name, document.querySelector('#map').open, document.querySelector('#map [aria-current=true]').dataset.chapter]")
            if got[:len(want)] != want or got[2] or got[3] != number or row[1] < 43 or not row[2] or ('+' in number) != ('延伸' in row[0]):
                wrong.append((width, number, row, got))
        page.page.click('#chapters')
        page.page.keyboard.press('Escape')
        shut = page.run("return [document.querySelector('#map').open, app.mode, document.activeElement.id]")
        page.page.click('#chapters')
        page.page.mouse.click(3, height - 3)
        if shut != [False, 'guide', 'chapters'] or page.run("return document.querySelector('#map').open") or page.errors:
            wrong.append((width, '關不掉', shut, page.errors))
        page.close()
    check('5種畫面大小：全部章節打得開、每一站含延伸都走得到，按Esc或點旁邊會關掉', not wrong, wrong)


LOOK = """const tank = table.stage.stream; if (tank.state.spin) { tank.state.spin = 0; tank.refresh(); }
  /* 0+的影片停著看字的時候也一直在播，船和秒數每次都不一樣，比的時候先撥到同一秒 */
  const film = table.stage.open; if (table.state.set === 'open') { Object.assign(film.state, { spin: 0, clock: [0, 0, 0] }); film.refresh(); } const seen = [], root = table.stage.scene; root.updateMatrixWorld(true);
  root.traverseVisible(node => { if (!node.isMesh) return; const each = node.isInstancedMesh ? Array.from(node.instanceMatrix.array.slice(0, node.count * 16), part => Math.round(part * 40)) : null; const shown = []; if (each) for (let k = 0; k < each.length; k += 16) if (each[k] || each[k + 1] || each[k + 2]) shown.push(k / 16 + '@' + each.slice(k, k + 15).join()); if (each && !shown.length) return; const list = [node.material].flat(); if (list.every(item => item.transparent && item.opacity < .02)) return;
    seen.push(shown.join('/') + node.matrixWorld.elements.map(part => Math.round(part * 40)).join() + ':' + list.map(item => (item.color ? item.color.getHexString() : '') + (item.map ? item.map.id : '')).join()); });
  return JSON.stringify({ say: document.querySelector('#say').textContent, note: document.querySelector('#note').textContent, acts: [...document.querySelectorAll('#acts button')].map(node => node.textContent), tags: [...document.querySelectorAll('#pins .on, .row-tag.on')].map(node => node.textContent).sort(), desk: table.state.mat > .5 ? seen.sort() : null, camera: app.camera })"""


def differ(old, new):
    old, new = json.loads(old), json.loads(new)
    lost = [(key, old[key], new[key]) for key in old if old[key] != new[key]]
    return [(key, sorted(set(a or []) ^ set(b or []))) if key == 'desk' else (key, a, b) for key, a, b in lost]


def test_same(browser):
    ACT = """if (guide.sortable) reorder(value); if (guide.unset) setFlag(20);
      if (guide.step.walk) { guide.step.walk(); SETTLE(); return; }
      if (guide.step.open && table.state.set === 'sync') { const turns = { '讓它少算一次': 'ABBAAB', '不用鎖得到2': 'BBBAAA', '三步都管': 'BABBAAA' }[guide.step.name]; for (const who of turns) { guide.step.touch(who); STEP(.3); } SETTLE(); return; }
      if (guide.step.open && table.state.set === 'lock') { for (const who of { '讓他們卡住': 'BABA', '再卡一次看看': 'BABBAAA' }[guide.step.name]) { guide.step.touch(who); STEP(.3); } SETTLE(); return; }
      if (guide.step.name === '先看到後面') { const go = document.querySelector('#acts .main'); if (go && go.textContent === '開始') { go.click(); SETTLE(); for (let turn = 0; turn < 12 && guide.step.open; turn++) { guide.step.touch('slot' + turn % 3); SETTLE(); } } else { toStep(guide.index + 1); SETTLE(); } return; }
      if (guide.step.open) { guide.step.touch('slot' + (guide.step.name === '搬走誰' ? 1 : table.stage.pages.state.at % 3)); SETTLE(); return; }
      if (guide.step.move && !guide.step.found) { guide.step.move(guide.step.show.cause); guide.step.judge(); SETTLE(); return; }
      const wish = ['會提早', '影片', '2秒', '10種', '只管寫回', '從讀取管到', '不會，會', '多打一把', '兩把一次', '拿不到就', '大家都先', '先存回', 'SSD', '最早進來', '比較少', '開始', '更好的排法', '在等下一段', ...(app.station === 'open' ? ['播放器', '還是一份', '關掉205', '還算', '不一定', '還能繼續播', '直接看答案'] : [])].map(word => [...document.querySelectorAll('#acts .choice:not([disabled]), #acts .quiet, #acts .main')].find(node => node.textContent.includes(word))).find(Boolean);
      if (wish) { wish.click(); SETTLE(); } else { const go = document.querySelector('#acts .main'); if (!go) throw new Error('「' + guide.step.name + '」沒有橘色按鈕：' + document.querySelector('#guide').innerText); go.click(); SETTLE(); }"""
    for station in ('intro', 'open', 'cpu', 'sync', 'lock', 'page', 'stream'):
        for order in ([['P2', 'P3', 'P1'], ['P2', 'P1', 'P3']] if station == 'cpu' else [None]):
            page = Page(browser, 1280, 720)
            page.run(CLOCK)
            page.run('openStation(value); SETTLE();', station)
            looks, bad, last = {}, [], None
            for turn in range(90):
                name = page.run('return guide.step.name')
                looks[name] = page.run(LOOK)
                if last and last != name and page.run('return guide.index - AT(value)', last) == 1 and last not in ('倒帶找原因', '先選一個', 'CPU', '前面有人', '猜猜看', '換你排', '鑰匙要管哪幾步', '四個辦法', '輪流做', '換你來等'):
                    here = page.run('return guide.index')
                    page.run("document.querySelector('#prev').click(); SETTLE();")
                    if page.run(LOOK) != looks[last]:
                        bad.append((last, '退回來不一樣', differ(looks[last], page.run(LOOK))))
                    page.run('toStep(0, true); SETTLE(); toStep(AT(value), true); SETTLE();', last)
                    if page.run(LOOK) != looks[last]:
                        bad.append((last, '跳過來不一樣', differ(looks[last], page.run(LOOK))))
                    page.run('toStep(value); SETTLE();', here)
                    looks[name] = page.run(LOOK)
                last = name
                if page.run(ENDED):
                    break
                page.run('toStep(guide.index + 1); SETTLE();' if name == 'CPU排程' else ACT, order)
            check(PLACE[station] + ('（' + '、'.join(order) + '）' if order else '') + '：退回上一步、直接跳步，教具、字幕、數字、名牌都和原本一樣', not bad and turn < 89, (turn, bad))
            page.close()


def test_leave(browser):
    REST = "return [app.scene.debug.scene.children.filter(node => node.renderOrder === 7 && node.visible).length, document.querySelectorAll('.plate').length, document.querySelector('#orders').hidden && document.querySelector('#causes').hidden ? 0 : 1, guide.dims.length, guide.tweens.length + (guide.reel ? 1 : 0) + (guide.run ? 1 : 0), app.scene.debug.st.hover]"
    left, blank, lost = [], [], []
    page = Page(browser, 1280, 720)
    page.run(CLOCK)
    for station in ('intro', 'open', 'cpu', 'sync', 'lock', 'page', 'stream'):
        page.run('openStation(value); SETTLE();', station)
        for index in range(page.run('return guide.steps.length')):
            for way in ("goHome();", "document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));", "document.querySelector('#to-lab').click();"):
                page.run("if (app.mode !== 'guide' || app.station !== value[0]) openStation(value[0]); toStep(value[1]); STEP(.9);" + way + ('' if 'lab' in way else 'STEP(1);'), [station, index])
                rest = page.run(REST)
                if rest != [0, 0, 0, 0, 0, None]:
                    left.append((station, index, way[:20], rest))
                if 'lab' in way:
                    if page.run("return document.querySelectorAll('.lab-page:not([hidden])').length") != 1 or not page.run("const page = document.querySelector('.lab-page:not([hidden])'); return page.innerText.trim().length > 20"):
                        blank.append((station, index))
            page.run("openStation(value[0]); toStep(value[1], true); SETTLE();", [station, index])
            look = page.run(LOOK)
            page.run("document.querySelector('#to-lab').click(); STEP(.2); document.querySelector('#to-lab').click(); SETTLE();")
            if page.run(LOOK) != look:
                lost.append((station, index, differ(look, page.run(LOOK))))
    check('每一步都從三條路離開過，小卡、名牌、圈線、動畫都收乾淨', not left, left)
    check('每一步按自由實驗都有東西，沒有空白頁', not blank, blank)
    check('從自由實驗回來，接著原本那一步，畫面一樣', not lost, lost)
    check('離開再回來：沒有程式錯誤', page.errors == [], page.errors)
    page.close()


def test_sound(browser):
    page = Page(browser, 1280, 720)
    page.run(CLOCK)
    before = page.run("return [sound.on, sound.context === null, document.querySelector('#sound').getAttribute('aria-pressed')]")
    page.page.click('#sound')
    after = page.run("return [sound.on, sound.context !== null, document.querySelector('#sound').getAttribute('aria-pressed')]")
    page.page.wait_for_function('Object.keys(sound.buffers).length === Object.keys(SOUND_FILES).length')
    page.run("for (const name in SOUND_FILES) { sound.last = {}; playSound(name); }")
    page.page.click('#sound')
    check('操作音效預設關著，右上角可以打開和關掉', before == [False, True, 'false'] and after == [True, True, 'true'] and page.run('return sound.on') is False and page.errors == [], (before, after, page.errors))
    page.close()


def test_header(browser):
    bad = []
    page = Page(browser, 1280, 720)
    page.run(CLOCK)
    for width, height in ((320, 568), (360, 640), (375, 667), (390, 844), (430, 932), (768, 1024), (800, 600), (844, 390), (667, 375), (568, 320), (1024, 768), (1280, 720), (1920, 1080)):
        page.page.set_viewport_size({'width': width, 'height': height})
        page.page.wait_for_timeout(60)
        for place in ('goHome()', "openStation('open')", "openStation('cpu')", "openStation('lock')", "openStation('stream')", "openLab('sync')", "openLab('lock')"):
            page.run(place + '; STEP(.1);')
            bad += page.run("""const list = [...document.querySelectorAll('header button, header a')].filter(node => node.offsetWidth && getComputedStyle(node).visibility !== 'hidden').map(node => [node.textContent.trim() || node.id, node.getBoundingClientRect()]), out = [];
              for (const [name, box] of list) { if (box.left < 0 || box.right > innerWidth + .5) out.push([innerWidth, value, name, '跑出去']); for (const [other, rect] of list) if (name !== other && box.left < rect.left && box.right > rect.left + 1) out.push([innerWidth, value, name, other, '重疊']); }
              return out""", place)
    check('標題列在13種大小都放得下，按鈕沒有被切掉或疊在一起', not bad, bad)
    page.close()


def test_calm(browser):
    for station in ('intro', 'open', 'cpu', 'sync', 'lock', 'page', 'stream'):
        page = Page(browser, 1280, 720, '?station=' + station, reduced_motion='reduce')
        page.run(CLOCK)
        page.run('window.DRAWN = 0; app.scene.debug.renderer.render = () => { DRAWN++; }; STEP(.5);')
        still, names = [], []
        for turn in range(80):
            name = page.run('return guide.step.name')
            names.append(name)
            if page.run(ENDED):
                break
            look = 'return [guide.step.name, table.state.time, table.stage.counter.state.at, table.stage.locks.state.at, table.stage.locks.state.pull.A, table.stage.locks.state.pull.B, table.stage.locks.state.spare, table.stage.pages.state.at, table.stage.pages.state.duel, table.stage.stream.state.at, table.stage.stream.state.duel, table.stage.stream.state.morph, table.stage.open.state.at, table.stage.open.state.strip, table.stage.open.state.zoom].join()'
            before, scene = page.run('return DRAWN'), page.run(look)
            if page.run('return Boolean(guide.step.walk)'):
                page.run('guide.step.walk(); STEP(.1);')
                if (page.run('return DRAWN') == before and page.run(look) != scene) or page.run('return guide.busy || guide.tweens.length > 0'):
                    still.append((turn, name))
                continue
            page.run("""if (guide.sortable) reorder(['P2', 'P3', 'P1']);
              const right = [...document.querySelectorAll('#acts button')].find(node => node.textContent.startsWith('多給一格')) || [...document.querySelectorAll('#acts .choice:not([disabled])')].find(node => ['一樣第30秒', '影片', '延伸', '2秒', '管到寫回', 'SSD', '第2份', '最久沒用', '反而更多', '不會，會', '大家都先', '播放器', '還是一份', '關掉205', '還算', '不一定', '還能繼續播'].some(word => node.textContent.includes(word)));
              if (guide.step.open && table.state.set === 'lock') guide.step.touch('AB'[value % 2]); else if (guide.step.open && table.state.set === 'sync') guide.step.touch(guide.step.name === '不用鎖得到2' ? 'AAABBB'[table.stage.counter.state.ops.length] : 'AB'[value % 2]); else if (guide.step.move && !guide.step.found) { guide.step.move(2); guide.step.judge(); } else if (guide.step.open) guide.step.touch('slot' + value % 3);
              else { const go = right || document.querySelector('#acts .main') || document.querySelector('#acts .quiet'); if (go) go.click(); else STEP(6); }
              STEP(.1);""", turn)
            if (page.run('return DRAWN') == before and page.run(look) != scene) or page.run('return guide.busy || guide.tweens.length > 0'):
                still.append((turn, name))
        check('減少動態：' + PLACE[station] + '走得到最後，有變化的時候畫面都會更新，沒有動畫', not still and page.run('return guide.index === guide.steps.length - 1') and page.errors == [], (still, names[-1], page.errors))
        page.close()


REDRAW = """window.SETTLE = () => { for (let i = 0; i < 2700 && (guide.busy || guide.tweens.length || guide.reel || app.scene.moving); i++) { FAKE += 1000 / 30; loop(FAKE); } for (let i = 0; i < 30; i++) { FAKE += 1000 / 30; loop(FAKE); } };
window.LOOK = () => { const out = [...document.querySelectorAll('#pins .on:not(.aside)')].filter(node => getComputedStyle(node).display !== 'none').map(node => { const box = node.getBoundingClientRect(); return ['名牌「' + node.textContent + '」', [box.left, box.top], 3]; });
  for (const node of document.querySelectorAll('#dims *')) { const list = (node.getAttribute('points') || node.getAttribute('d') || '').match(/-?[\\d.]+/g); if (list) out.push(['外框', list.map(Number), 3]); }
  app.scene.stage.scene.traverseVisible(node => { if (node.isMesh) { node.updateWorldMatrix(true, false); out.push(['桌上的東西' + node.id, [...node.matrixWorld.elements], .05]); } });
  return out; };
window.STALE = () => { const old = LOOK(); app.scene.wake(); loop(FAKE); const now = LOOK(), same = (a, b) => a[0] === b[0] && a[1].length === b[1].length && a[1].every((value, i) => Math.abs(value - b[1][i]) <= a[2]), lost = (from, to) => from.filter(a => !to.some(b => same(a, b))).map(a => a[0]);
  return [...lost(now, old).map(name => '少了' + name), ...lost(old, now).map(name => '還留著' + name)]; };"""


def notice(page):
    page.page.wait_for_timeout(30)
    page.run('SETTLE();')


def test_redraw(browser):
    names = ('intro', 'open', 'cpu', 'sync', 'lock', 'page', 'stream')
    stale, count = [], 0
    for quiet in (False, True):
        for station in names:
            page = Page(browser, 1280, 720, **({'reduced_motion': 'reduce'} if quiet else {}))
            page.run(CLOCK + REDRAW)
            page.run('openStation(value); SETTLE();', station)
            rng = random.Random(11)
            for turn in range(170 if not quiet else 90):
                last = page.run('return guide.index === guide.steps.length - 1')
                if not quiet and turn < 110 and not last:
                    page.run("toStep(guide.index + 1); SETTLE();" if page.run('return guide.step.name') == 'CPU排程' else PLAY, turn)
                    press = '照主線'
                else:
                    press = page.run("""if (app.mode !== 'guide' || app.station !== value[1]) { openStation(value[1]); SETTLE(); return '回到這一站'; }
                      const list = [...document.querySelectorAll('#acts button:not([disabled]), #orders:not([hidden]) button, #causes:not([hidden]) button, #prev')].filter(node => node.offsetParent !== null), node = value[0] < .4 && document.querySelector('#acts .main:not([disabled])') || list[Math.floor(value[0] * 1e4) % list.length], name = node.textContent.trim() || node.id; node.click(); SETTLE(); return name;""", [rng.random(), station])
                if page.run("return app.mode === 'guide' && !guide.busy"):
                    count += 1
                    notice(page)
                    found = page.run('return STALE()')
                    if found:
                        stale.append(('減少動態' if quiet else '一般', PLACE[station], page.run('return guide.step.name'), press, found))
            for name, way, presses in WAYS if station == 'stream' else []:
                page.run('openStation(value[0]); toStep(guide.steps.findIndex(step => step.name === value[1])); SETTLE(); if (guide.step.going) { guide.step.begin(); SETTLE(); }', [station, name])
                for text in presses:
                    page.run("const node = value[0] === '重播' ? document.querySelector('#again') : [...document.querySelectorAll('#acts button')].find(node => node.textContent.includes(value[0]) && !node.disabled); if (!node) throw new Error(value[1] + '：按不到「' + value[0] + '」，現在有' + document.querySelector('#acts').innerText.replace(/\\n/g, '、')); node.click(); SETTLE();", [text, name + '，' + way])
                    count += 1
                    notice(page)
                    found = page.run('return STALE()')
                    if found:
                        stale.append(('減少動態' if quiet else '一般', PLACE[station], name, way + '，' + text, found))
            if page.errors:
                stale.append((PLACE[station], '程式錯誤', page.errors))
            page.close()
    check('按了以後畫面會自己更新，不用等別的東西叫它重畫（七站，一般和減少動態，看了%d次）' % count, not stale and count > 900, stale)


TERMS = {'兩邊': ['生產者', '消費者'], '中間': ['有限的暫存區'], '數量': ['空位', '片段'], '拿和交': ['拿牌', '交牌'], '鎖': ['一個在放', '一個在拿']}
SEEN = """() => { const list = [...document.querySelectorAll('.plate.on:not(.aside)')].filter(node => { const box = node.getBoundingClientRect(); return getComputedStyle(node).visibility !== 'hidden' && box.width > 0 && box.left >= -1 && box.right <= innerWidth + 1 && box.top >= 0 && box.bottom <= document.querySelector('#guide').getBoundingClientRect().top + 1; });
  return { plates: list.map(node => node.textContent), tabs: [...document.querySelectorAll('#acts .choice.on')].map(node => node.textContent), open: document.querySelector('#acts [aria-expanded]') ? document.querySelector('#acts [aria-expanded]').getAttribute('aria-expanded') : null, say: document.querySelector('#say').textContent, drawn: window.DRAWN }; }"""


def test_squat(browser):
    wrong, cards = [], 0
    for width, height, zoom in SCREENS + [(640, 360, 1), (667, 331, 1), (750, 342, 1)]:
        page = Page(browser, width, height, '?dpr=.2')
        page.run(CLOCK + "openStation('lock'); SETTLE(); toStep(AT('死結')); SETTLE();")
        look = """const lie = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
          const list = [...document.querySelectorAll('.plate.on:not(.aside)')].map(node => ({ text: node.textContent, side: node.classList.contains('a') ? 'A' : node.classList.contains('b') ? 'B' : '', box: node.getBoundingClientRect() }));
          const head = document.querySelector('header').getBoundingClientRect().bottom, card = document.querySelector('#guide').getBoundingClientRect().top;
          return ['A', 'B'].flatMap(who => { const mine = list.filter(item => item.side === who), at = app.scene.anchor('@hand' + who);
            if (mine.length !== 1 || !mine[0].text.startsWith(who)) return [who + '沒有名字：' + mine.map(item => item.text)];
            const { box, text } = mine[0], middle = (box.left + box.right) / 2, other = app.scene.anchor('@hand' + (who === 'A' ? 'B' : 'A'));
            return [box.left < 0 || box.right > innerWidth || box.top < head - 1 || box.bottom > card + 1 ? text + '跑出去' : '', list.some(item => item !== mine[0] && lie(item.box, box)) ? text + '疊到別的名牌' : '', Math.abs(middle - at.x) > Math.abs(middle - other.x) ? text + '離另一個人比較近' : ''].filter(Boolean); });"""
        for cause in (None, 0, 1, 2, 3):
            if cause is not None:
                page.run("document.querySelectorAll('#causes button')[value].click(); SETTLE();", cause)
            wrong += [(sized(width, height, zoom), cause, item) for item in page.run(look)]
            cards += 1
            if cause is not None:
                page.run("HIT('回到四件事'); SETTLE();")
        wrong += [(width, height, error) for error in page.errors]
        page.close()
    check('死結那一頁和四種改法（%d種大小，%d張）：A和B都有寫名字，掛在自己的托盤上，沒有跑出去或疊在一起' % (len(SCREENS) + 3, cards), not wrong, wrong)
    wrong = []
    page = Page(browser, 667, 331, '?dpr=.2')
    page.run(CLOCK + "openStation('stream'); SETTLE(); toStep(AT('差在哪裡')); SETTLE();")
    where = "return [getComputedStyle(document.querySelector('#note'), '::before').content.replace(/\"/g, ''), [...document.querySelectorAll('.plate.on:not(.aside)')].map(node => node.textContent).find(text => text.includes('秒播完')) || '']"
    for start in (3, 4, 5):
        row = by_second(CAUSE_NETS['什麼時候播'], 10, 3, start)
        told = '存了%d段，途中等%d秒，第%d秒播完' % (row['rows'][start - 1]['count'], row['waited'], row['end'])
        page.run("HIT(value + '秒'); SETTLE();", start)
        for size in ((667, 331), (375, 667), (667, 331), (1280, 720)):
            turned(page, size, 200)
            page.run('STEP(1)')
            now = page.run(where)
            if now != ([told + '。', ''] if size == (667, 331) else ['none', '先等%d秒，' % start + told]):
                wrong.append((start, size, now, told))
        turned(page, (667, 331), 200)
    check('第4站第5步等了幾秒、第幾秒播完：很矮的手機寫在說明裡，轉成別的方向回到桌上，數字跟另外算的一樣', not wrong and not page.errors, (wrong, page.errors))
    page.close()


def ways(browser, size, start):
    def told(page):
        page.page.wait_for_timeout(120)
        page.run("let t = 0; while ((guide.busy || guide.tweens.length || app.scene.moving) && t < 60) { STEP(.25); t += .25; } STEP(3);")

    def opened(where):
        page = Page(browser, *where, '?dpr=.2')
        page.run(CLOCK + "document.head.append(Object.assign(document.createElement('style'), { textContent: '*, *::before, *::after { transition: none !important; animation: none !important; }' })); openStation('stream');")
        told(page)
        page.run("toStep(AT('生產者消費者'));")
        told(page)
        return page

    def tap(page, name):
        page.run("[...document.querySelectorAll('#acts button')].find(node => node.textContent === value).click();", name)
        told(page)

    def turn(page, where):
        turned(page, where)
        told(page)

    def look(page):
        return page.run("""const on = [...document.querySelectorAll('.plate.on')], card = document.querySelector('#guide');
          return { card: Math.round(card.offsetHeight), seen: on.filter(node => !node.classList.contains('aside')).map(node => node.textContent), lost: on.filter(node => node.classList.contains('aside')).map(node => node.textContent),
            desk: ['@net', '@screen', '@tray'].map(name => app.scene.anchor(name)).flatMap(at => [Math.round(at.x), Math.round(at.y)]) };""")

    out = {name: {} for name in ('直接進入', '轉進來再展開', '展開後轉', '展開後轉再換一組換回來', '轉過再收起重開')}
    page = opened(size)
    tap(page, '對照專有名詞')
    for tab in TERMS:
        tap(page, tab)
        out['直接進入'][tab] = look(page)
    page.close()
    page = opened(start)
    turn(page, size)
    tap(page, '對照專有名詞')
    for tab in TERMS:
        tap(page, tab)
        out['轉進來再展開'][tab] = look(page)
    tap(page, '收起專有名詞')
    for tab in TERMS:
        turn(page, start)
        tap(page, '對照專有名詞')
        tap(page, tab)
        turn(page, size)
        out['展開後轉'][tab] = look(page)
        tap(page, next(name for name in TERMS if name != tab))
        tap(page, tab)
        out['展開後轉再換一組換回來'][tab] = look(page)
        tap(page, '收起專有名詞')
        tap(page, '對照專有名詞')
        tap(page, tab)
        out['轉過再收起重開'][tab] = look(page)
        tap(page, '收起專有名詞')
    out['出錯'] = page.errors
    page.close()
    return out


SPINS = [((640, 360), (360, 640)), ((667, 331), (375, 553)), ((667, 375), (375, 667)), ((750, 342), (390, 664)), ((844, 390), (390, 844)), ((320, 568), (568, 320)), ((375, 667), (667, 375)), ((1280, 720), (1024, 768))]


def test_ways(browser):
    for size, start in SPINS:
        out = ways(browser, size, start)
        errors = out.pop('出錯')
        base, flat = out['直接進入'], size[0] > size[1] and size[1] <= 430
        same = lambda now, tab: now['seen'] == base[tab]['seen'] and abs(now['card'] - base[tab]['card']) <= 1 and all(abs(a - b) <= 2 for a, b in zip(now['desk'], base[tab]['desk']))
        odd = [(way, tab, now, base[tab]) for way, tabs in out.items() for tab, now in tabs.items() if (flat or way != '展開後轉') and not same(now, tab)]
        check('第4站名詞%d×%d：直接進入、轉進來再展開、%s轉過再收起重開，五組看到的都一樣' % (*size, '展開後轉、' if flat else '展開後轉再換一組、'), not odd and not errors, (odd[:3], errors))
        lost = [(way, tab, now['lost']) for way, tabs in out.items() for tab, now in tabs.items() if now['lost'] or now['seen'] != base[tab]['seen']]
        check('第4站名詞%d×%d：每一種進法，五組的名牌都沒有收起來' % size, not lost, lost)
        if not flat:
            jump = [(tab, now['card'], base[tab]['card']) for tab, now in out['展開後轉'].items() if now['card'] > base[tab]['card'] + 1]
            check('第4站名詞%d×%d：展開後轉，說明卡只會變矮，不會多擋住桌子' % size, not jump, jump)


def test_terms(browser):
    english = {'生產者': 'Producer', '消費者': 'Consumer', '有限的暫存區': 'Bounded Buffer', '空位': 'empty', '片段': 'full', '拿牌': 'wait()', '交牌': 'signal()'}

    def fits(now, tab, small=False):
        want = [(english.get(word, word) if small else word) for word in TERMS[tab]]
        return now['tabs'] == [tab] and now['open'] == 'true' and len(now['plates']) == len(want) and all(any(word in plate for plate in now['plates']) for word in want)

    def start(width=1280, height=720, station='stream', **options):
        page = Page(browser, width, height, '?dpr=.3&station=' + station, **options)
        page.run("const d = app.scene.debug.renderer, real = d.render; window.DRAWN = 0; d.render = (...list) => { DRAWN++; return real.apply(d, list); }; const at = guide.steps.findIndex(step => step.name === '生產者消費者'); toStep(at < 0 ? guide.steps.length - 1 : at, true);")
        page.page.wait_for_timeout(1500)
        return page

    def press(page, text, rest=900):
        page.page.locator('#acts button', has_text=text).first.click()
        page.page.wait_for_timeout(rest)
        return page.page.evaluate(SEEN)

    def still():
        page = start()
        press(page, '對照專有名詞')
        page.page.mouse.move(4, 300)
        page.page.wait_for_timeout(3500)
        out = [(tab, press(page, tab)) for tab in ('中間', '數量', '拿和交', '鎖', '兩邊')]
        return page, all(fits(now, tab) for tab, now in out), out

    def quick():
        page = start()
        press(page, '對照專有名詞')
        page.run("for (const text of ['中間', '數量', '拿和交', '鎖', '兩邊', '拿和交', '數量']) [...document.querySelectorAll('#acts button')].find(node => node.textContent === text).click();")
        page.page.wait_for_timeout(900)
        first = page.page.evaluate(SEEN)
        for tab in ('中間', '鎖', '拿和交'):
            page.page.locator('#acts button', has_text=tab).first.click()
        page.page.wait_for_timeout(900)
        last = page.page.evaluate(SEEN)
        return page, fits(first, '數量') and fits(last, '拿和交'), (first, last)

    def fold():
        page = start()
        plain = page.page.evaluate(SEEN)
        once = press(page, '對照專有名詞')
        shut = press(page, '收起專有名詞')
        again = press(page, '對照專有名詞')
        return page, fits(once, '兩邊') and shut['plates'] == plain['plates'] == ['生產者', '消費者'] and shut['open'] == 'false' and fits(again, '兩邊'), (plain, once, shut, again)

    def away():
        page = start()
        press(page, '對照專有名詞')
        press(page, '鎖')
        page.run("openStation('page');")
        page.page.wait_for_timeout(2500)
        other = page.page.evaluate(SEEN)
        page.run("openStation('stream');")
        page.page.wait_for_timeout(2500)
        back = page.page.evaluate(SEEN)
        now = press(page, '對照專有名詞')
        return page, not any('一個在' in text for text in other['plates']) and back['plates'] == ['生產者', '消費者'] and fits(now, '兩邊'), (other, back, now)

    def resize():
        page = start()
        press(page, '對照專有名詞')
        press(page, '數量')
        out = []
        for size in ((1024, 700), (390, 844), (1280, 720)):
            page.page.set_viewport_size({'width': size[0], 'height': size[1]})
            page.page.wait_for_timeout(1300)
            out.append((size, page.page.evaluate(SEEN)))
        now = press(page, '拿和交')
        return page, all(fits(seen, '數量', True) if size[0] < 700 else fits(seen, '數量') for size, seen in out) and fits(now, '拿和交'), (out, now)

    def turn():
        page = start(375, 667)
        press(page, '對照專有名詞')
        out = [press(page, '數量')]
        for size in ((667, 375), (375, 667)):
            page.page.set_viewport_size({'width': size[0], 'height': size[1]})
            page.page.wait_for_timeout(1300)
            out.append(page.page.evaluate(SEEN))
        now = press(page, '中間')
        return page, all(item['tabs'] == ['數量'] and len(item['plates']) == 2 and 'empty' in ''.join(item['plates']) for item in out) and fits(now, '中間', True), (out, now)

    def calm():
        page = start(reduced_motion='reduce')
        out = [('兩邊', press(page, '對照專有名詞'))] + [(tab, press(page, tab)) for tab in ('中間', '數量', '拿和交', '鎖')]
        return page, all(fits(now, tab) for tab, now in out), out

    def moving():
        page = start()
        page.run("toStep(guide.steps.findIndex(step => step.name === '如果是直播'), true);")
        page.page.wait_for_timeout(900)
        page.page.locator('#acts .main').click()
        page.page.wait_for_timeout(2600)
        out = [('兩邊', press(page, '對照專有名詞'))] + [(tab, press(page, tab)) for tab in ('中間', '數量', '拿和交', '鎖')]
        return page, all(fits(now, tab) for tab, now in out), out

    def quiet():
        page = start()
        press(page, '對照專有名詞')
        page.page.mouse.move(4, 300)
        page.page.wait_for_timeout(3500)
        old = page.run('return DRAWN')
        page.page.wait_for_timeout(1200)
        idle = page.run('return DRAWN') - old
        now = press(page, '數量')
        return page, idle == 0 and now['drawn'] > old and fits(now, '數量'), (idle, now)

    def third():
        page = start(station='page')
        plain = page.page.evaluate(SEEN)
        page.page.mouse.move(4, 300)
        page.page.wait_for_timeout(2500)
        once = press(page, '對照專有名詞')
        shut = press(page, '收起專有名詞')
        return page, once['open'] == 'true' and any('Frame' in text for text in once['plates']) and not any('Frame' in text for text in plain['plates'] + shut['plates']), (plain, once, shut)

    for name, act in (('完全靜止以後再換', still), ('連續按很快', quick), ('展開、收起、再展開', fold), ('換到別的站再回來', away), ('改視窗大小', resize), ('手機轉方向', turn), ('減少動態', calm), ('一般動畫', moving), ('平常沒有在重畫，按了才畫', quiet), ('第3站的對照專有名詞', third)):
        page, good, detail = act()
        check('按名詞，名牌自己會換（用真的時間，不幫它重畫）：' + name, good and page.errors == [], (detail, page.errors))
        page.close()


BOXES = """const list = [...document.querySelectorAll('#pins .on, #wait.on')].filter(node => getComputedStyle(node).display !== 'none' && !(short() && node.classList.contains('aside')) && !((narrow() || short()) && node.classList.contains('tip'))).map(node => ({ name: node.textContent, box: node.getBoundingClientRect(), own: node.classList.contains('row-tag') })), bad = [];
  const low = document.querySelector('#guide').getBoundingClientRect().top, high = document.querySelector('header').getBoundingClientRect().bottom, size = innerWidth + 'x' + innerHeight, slack = short() ? 4 : 1;
  for (const a of list) { if (a.box.bottom > low + 1 || a.box.top < high - 1 || a.box.left < -1 || a.box.right > innerWidth + 1) bad.push([size, value, a.name, '跑出去']);
    for (const b of list) if (a.name < b.name && a.box.left < b.box.right - slack && b.box.left < a.box.right - slack && a.box.top < b.box.bottom - 1 && b.box.top < a.box.bottom - 1) bad.push([size, value, a.name, b.name, '重疊']); }
  return bad"""


EDGES = """const { THREE, camera } = app.scene.debug, stage = app.scene.stage, spot = new THREE.Vector3(), big = stage.layout.mat.w - 1, edge = { top: 1e9, bottom: -1e9, left: 1e9, right: -1e9 };
  stage.refresh(); stage.scene.updateMatrixWorld(true);
  const visit = node => { if (!node.visible || (node === stage.die && stage.state.aside > .5)) return;
    if (node.isMesh && !node.isInstancedMesh && node.material.opacity !== 0) { if (!node.geometry.boundingBox) node.geometry.computeBoundingBox(); const { min, max } = node.geometry.boundingBox;
      if (Math.max((max.x - min.x) * node.scale.x, (max.z - min.z) * node.scale.z) < big) for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) { spot.set(x, y, z).applyMatrix4(node.matrixWorld).project(camera); const left = (spot.x + 1) / 2 * innerWidth, top = (1 - spot.y) / 2 * innerHeight; edge.top = Math.min(edge.top, top); edge.bottom = Math.max(edge.bottom, top); edge.left = Math.min(edge.left, left); edge.right = Math.max(edge.right, left); } }
    node.children.forEach(visit); };
  visit(stage.scene);
  const low = document.querySelector('#guide').getBoundingClientRect().top, high = document.querySelector('header').getBoundingClientRect().bottom, bad = [];
  if (edge.bottom > low) bad.push('下面被說明卡擋住' + Math.round(edge.bottom - low)); if (edge.top < high) bad.push('上面被標題列擋住' + Math.round(high - edge.top)); if (edge.left < 0 || edge.right > innerWidth) bad.push('左右超出畫面');
  return bad.length ? [[innerWidth + 'x' + innerHeight, value, ...bad]] : []"""


def test_framing(browser):
    cut = []
    for width, height in ((1280, 720), (1366, 650), (1536, 730), (1920, 950), (2560, 1080), (3440, 1440), (844, 390), (667, 375), (390, 844), (375, 667), (360, 640), (768, 1024)):
        page = Page(browser, width, height, '?station=cpu')
        page.run(CLOCK)
        for station in ('open', 'cpu', 'sync', 'lock', 'page', 'stream'):
            page.run('openStation(value); SETTLE();', station)
            for name in page.run("return guide.steps.filter(step => !['先選一個', 'CPU', '一張圖片', '一顆1秒'].includes(step.name) && !(step.skip && step.skip())).map(step => step.name)"):
                page.run('GO(value)', name)
                cut += page.run(EDGES, name)
                if name in ('猜猜看', '會提早做完嗎', '誰等更久', '倒帶找原因', '鑰匙要管哪幾步', '搬走誰', '先看到後面', '多給一格', '打開播放器', '關掉一個', '打開看裡面', '認認看'):
                    page.run('toStep(guide.index); SETTLE();')
                    cut += page.run(EDGES, name + '，還沒回答')
        page.close()
    check('12種畫面大小、每一步，桌上的教具都完整看得到，沒有被說明卡擋住', not cut, cut)


def test_labels(browser):
    covered = []
    for width, height in ((1280, 720), (1366, 768), (1920, 1080), (390, 844), (430, 932), (768, 1024), (844, 390), (667, 375)):
        page = Page(browser, width, height, '?station=cpu')
        page.run(CLOCK)
        for order in (['P2', 'P3', 'P1'], ['P2', 'P1', 'P3']):
            page.run("GO('換你排'); reorder(value); STEP(1);", order)
            for name in page.run('return guide.steps.filter(step => !(step.skip && step.skip())).map(step => step.name)'):
                page.run('GO(value)', name)
                covered += page.run(BOXES, name)
        for second in range(31):
            page.run("if (guide.step.name !== '猜猜看') GO('猜猜看'); setFlag(value); STEP(.05);", second)
            covered += page.run(BOXES, '猜第' + str(second) + '秒')
        page.run("GO('猜猜看'); document.querySelector('#acts .main').click(); STEP(.3);")
        for time in (1, 5, 12, 16, 23, 25, 26.5, 29):
            page.run('table.state.time = value; STEP(.04);', time)
            covered += page.run(BOXES, '做到第' + str(time) + '秒')
        page.run("toStep(AT('平均')); STEP(2.5); document.querySelector('#acts .main').click(); STEP(2);")
        covered += page.run(BOXES, '拉平')
        page.run("GO('誰等更久'); toStep(AT('誰等更久')); SETTLE();")
        covered += page.run(BOXES, '問誰等更久')
        page.run("openStation('sync'); SETTLE();")
        covered += page.run(BOXES, '第2站開場')
        for name in page.run('return guide.steps.map(step => step.name)'):
            page.run('GO(value)', name)
            if name != '20種排法':
                covered += page.run(BOXES, name)
        page.run("GO('加1有三步'); toStep(AT('讓它少算一次')); SETTLE();")
        covered += page.run(BOXES, '還沒開始排')
        for who in 'ABBABA':
            page.run('guide.step.touch(value); STEP(3);', who)
            covered += page.run(BOXES, '換' + who)
        page.run('SETTLE();')
        page.run(MAIN)
        for number in range(1, 7):
            page.run('guide.step.move(value); SETTLE();', number)
            covered += page.run(BOXES, '倒帶第' + str(number) + '步')
        page.run("GO('鑰匙要管哪幾步');")
        for text in ('只管讀取', '只管寫回'):
            page.run('PRESS(value); SETTLE();', text)
            covered += page.run(BOXES, text)
        page.run("toStep(AT('三步都管')); SETTLE();")
        for who in 'ABAABBB':
            page.run('guide.step.touch(value); STEP(2.4);', who)
            covered += page.run(BOXES, '有鑰匙，點' + who)
        page.run("GO('20種排法');")
        small = page.run("""const box = document.querySelector('#orders').getBoundingClientRect(), low = document.querySelector('#guide').getBoundingClientRect().top; const list = [...document.querySelectorAll('#orders button')].map(node => node.getBoundingClientRect());
          return [box.bottom <= low + 1, box.left >= 0 && box.right <= innerWidth, Math.min(...list.map(b => b.height)), Math.min(...list.map(b => b.width))]""")
        if not small[0] or not small[1] or small[2] < 30 or small[3] < 110:
            covered.append((width, height, '20種排法', small))
        page.run("openStation('lock'); SETTLE();")
        covered += page.run(BOXES, '第2站延伸開場')
        for name in page.run('return guide.steps.map(step => step.name)'):
            page.run('GO(value)', name)
            covered += page.run(BOXES, name)
        for step, turns in (('讓他們卡住', 'ABAB'), ('再卡一次看看', 'BABBAAA')):
            page.run("GO(value); toStep(AT(value)); SETTLE();", step)
            for who in turns:
                page.run('guide.step.touch(value); STEP(2.4);', who)
                covered += page.run(BOXES, step + '，點' + who)
        page.close()
    check('第1站和第2站（含延伸），8種畫面大小、每一步、每個猜測秒數，標籤都沒有跑出去或互相蓋住', not covered, covered)
    small = []
    for width, height in ((320, 568), (360, 640), (375, 553), (375, 667), (412, 915), (844, 390), (667, 375)):
        page = Page(browser, width, height, '?station=sync')
        page.run(CLOCK)
        page.run("GO('加1有三步'); toStep(AT('20種排法')); SETTLE();")
        few = page.run("const box = document.querySelector('#orders').getBoundingClientRect(); return box.bottom <= document.querySelector('#guide').getBoundingClientRect().top + 1")
        page.run("PRESS('10種'); STEP(.3);")
        found = page.run("""const box = document.querySelector('#orders').getBoundingClientRect(), low = document.querySelector('#guide').getBoundingClientRect().top; const list = [...document.querySelectorAll('#orders button')].map(node => node.getBoundingClientRect());
          return [box.bottom <= low + 1, box.left >= 0 && box.right <= innerWidth, Math.min(...list.map(b => b.height)), Math.min(...list.map(b => b.width)), box.top >= document.querySelector('header').getBoundingClientRect().bottom]""")
        if not few or not found[0] or not found[1] or found[2] < 24 or found[3] < 110 or not found[4]:
            small.append((width, height, few, found))
        page.close()
    check('小手機和橫放的手機：20種排法沒有壓到說明卡，也沒有躲到標題列下面，每一排都點得到', not small, small)


TESTS = {
    'FLAT': [
        test_p0, test_lab, test_sync_lab, test_lock_lab, test_page_lab, test_stream_lab, test_edges, test_pages, test_readme,
    ],
    'SOFT': [
        test_loading, test_about, test_home, test_answer, test_choose, test_guide, test_sync, test_lock, test_watch, test_moves, test_controls, test_routes, test_waiting, test_rotate, test_gate, test_dragging, test_ink, test_branches, test_tapping, test_crowd, test_words, test_sorted, test_stale, test_cues, test_return, test_halfway,
        test_phone, test_again, test_intro, test_entries, test_open, test_open_taps, test_open_keys, test_page, test_stream, test_turn, test_cards, test_tokens, test_stream_rest, test_causes, test_truth, test_scenes, test_steady, test_ruler, test_chapters, test_same, test_reason, test_measure,
        test_leave, test_sound, test_header, test_calm, test_redraw, test_terms, test_ways, test_squat, test_framing, test_labels,
    ]
}

if __name__ == '__main__':
    with sync_playwright() as player:
        for kind, args in (('FLAT', FLAT), ('SOFT', SOFT)):
            browser = player.chromium.launch(executable_path=CHROME, args=args)
            run_all(browser, TESTS[kind])
            browser.close()
    sys.exit(finish(TESTS['FLAT'] + TESTS['SOFT']))
