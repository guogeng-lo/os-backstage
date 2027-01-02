# OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt
import contextlib
import io
import json
import pathlib
import sys
from playwright.sync_api import sync_playwright

REPORT = sys.argv[sys.argv.index('--report') + 1] if '--report' in sys.argv else None
sys.argv = sys.argv[:1]
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import ui_test as ui

FACTS = 'const desk = table.stage.stream, real = desk.now, memory = {}; desk.now = () => { const f = Object.assign({}, real()); f.waits = Object.assign({}, f.waits); %s; return f; };'
KEEP = 'window.watch = () => {};'
FULL = ('牌拿光了', ['3段', '播放拿走', '把牌交出去'])
EMPTY = ('換播放在等', ['下載'])
CASES = [
    ('第2步播放已經恢復，下面還寫只能等', ('換你來等', ['播放一段', '播放一段', '下載一段']), KEEP, 'BAD', '播放只能等'),
    ('第2步下載已經恢復，下面還寫只能等', ('換你來等', ['下載一段', '下載一段', '下載一段', '不行，先等', '播放一段', '下載一段', '播放一段']), KEEP, 'BAD', '下載只能等'),
    ('第7步牌已經離開手上，名牌還說在手上', FULL, FACTS % "if (f.step && f.step.kind === 'give' && f.step.who === 'd') f.woken = 'd'", 'BAD', '拿到空位牌了'),
    ('第7步下載還沒拿到牌，就說拿到了', FULL, FACTS % 'if (f.step && f.step.wake) { f.woken = f.step.wake; f.waits[f.step.wake] = false; }', 'BAD', '拿到空位牌了'),
    ('第7步下載已經放進去，名牌還寫在等', FULL, FACTS % 'if (f.waits.d) memory.k = f.k; if (f.k >= memory.k && f.k <= memory.k + 2) f.waits.d = true', 'BAD', '下載在等空位牌'),
    ('第7步播放還沒拿到牌，就說拿到了', EMPTY, FACTS % 'if (f.step && f.step.wake) { f.woken = f.step.wake; f.waits[f.step.wake] = false; }', 'BAD', '拿到片段牌了'),
    ('第7步播放已經拿走，名牌還寫在等', EMPTY, FACTS % 'if (f.waits.p) memory.k = f.k; if (f.k >= memory.k && f.k <= memory.k + 2) f.waits.p = true', 'BAD', '播放在等片段牌'),
    ('第1段早就播完了，名牌還寫播第1段', ('換你來等', ['播放一段']), FACTS % 'if (f.shown) f.shown = 1', 'BAD', '播第1段'),
    ('暫存區的段數慢一步才變', ('換你來等', ['下載一段']), FACTS % 'const ops = desk.state.ops; f.count = f.k > 1 ? ops[f.k - 2].count : 0', 'BAD', '存了'),
    ('「下一個播」指錯格子', ('換你來等', ['下載一段']), "const desk = table.stage.stream, real = desk.anchor; desk.anchor = name => { const p = real(name); if (name !== 'take') return p; const wide = real('slot1').u - real('slot0').u; return Object.assign({}, p, { u: p.u + wide }); };", 'BAD', '下一個播'),
    ('「下一個放」畫在錯的格子', ('換你來等', ['下載一段']), "const judge = TRUE_; window.TRUE_ = () => { const goal = table.stage.stream.group.children.find(node => node.isMesh && node.geometry.parameters && Math.abs(node.geometry.parameters.width - 4.3) < 1e-6 && Math.abs(node.geometry.parameters.height - 2.75) < 1e-6); if (goal && goal.visible) { const wide = table.stage.stream.anchor('slot1').u - table.stage.stream.anchor('slot0').u; goal.position.x += goal.position.x > 0 ? -wide : wide; } judge(); };", 'BAD', '「下一個放」在第'),
    ('名牌收起來又跑出來', ('換你來等', ['播放一段']), "let n = 0; const judge = TRUE_; window.TRUE_ = () => { const node = guide.labels[0].node; if (node.classList.contains('on')) n++; if (n > 8 && n < 20) node.classList.add('aside'); judge(); };", 'HOPS', '下載'),
    ('動畫途中，下面那一句還來不及讀完就換掉', ('換你來等', ['播放一段', '播放一段', '下載一段']), "let n = 0; const real = watch; const judge = TRUE_; window.TRUE_ = () => { n++; if (guide.busy && n % 10 === 0) real(n % 20 ? '哪裡會轉圈圈？' : '下載跟得上嗎？'); judge(); };", 'HINTS', '哪裡會轉圈圈'),
    ('空位牌的張數照看得到的空格寫', ('牌子', ['先拿一張空位牌']), FACTS % "f.pile = Object.assign({}, f.pile, { E: desk.state.slots - f.count })", 'BAD', '空位牌3張'),
    ('動畫播完說明卡才變高，桌子跳一下', ('牌子', ['先拿一張空位牌', '放進去', '翻面']), "const real = watch; window.watch = text => { document.querySelector('#guide').style.minHeight = '0'; real(text); };", 'JUMP', '說明卡'),
    ('按了名詞，畫面沒有跟著更新', ('生產者消費者', ['對照', '中間', '數量']), "const real = app.scene.wake; app.scene.wake = () => { if (window.FORCE) real(); };", 'STALE', '名牌'),
    ('第8步，把斷線說成位子放滿了', ('一次斷5秒', ['換成12個', '改等幾秒', '等3秒', '等3秒', '等1秒', '現在開始播']), "const real = explainWait; window.explainWait = run => { const why = real(run); return Object.assign(why, { full: why.cut, cut: [] }); };", 'CAUSE', '不可能放滿12個位子'),
    ('第5步，兩秒沒地方放卻只說少了一段', ('什麼時候播', ['先等1秒', '再等1秒', '再等1秒', '再等1秒', '再等1秒', '再等1秒', '現在開始播']), "const real = explainBuffer; window.explainBuffer = run => { const why = real(run); return Object.assign(why, { lost: why.lost.slice(0, 1) }); };", 'CAUSE', '說少下載1段'),
    ('多了一句沒有登記過的話', ('換你來等', ['播放一段']), "const real = tell; window.tell = (say, note) => real(say, '這一句沒有登記過。');", 'LOST', '這一句沒有登記過'),
]
CLICK = """const [name, presses] = value; if (app.station !== 'stream') openStation('stream'); toStep(guide.steps.findIndex(step => step.name === name)); PLAYED();
  for (const text of presses) { const button = [...document.querySelectorAll('#acts button')].find(node => node.textContent.includes(text) && !node.disabled); if (!button) return '按不到「' + text + '」'; button.click(); if (window.EACH) EACH(text); else PLAYED(); }
  return ''"""
CAUGHT = """if (value === 'BAD') return [...BAD].filter(([key, row]) => row.most > 3 || key.includes('｜桌上｜')).map(([key, row]) => key.split('｜').slice(0, 3).join('｜') + '　' + (row.most / 30).toFixed(1) + '秒');
  if (value === 'HOPS') return [...HOPS].map(item => item.join('　')); if (value === 'HINTS') return [...HINTS].map(([text, run]) => [text, run]);
  if (value === 'JUMP' || value === 'STALE') return OUT;
  return [...LOST];"""
CAUSE_OF = {'一次斷5秒': (12, 7), '什麼時候播': (3, 6)}
WATCHES = {
    'JUMP': "window.OUT = []; const tall = () => document.querySelector('#guide').offsetHeight; window.EACH = text => { T1(); T1(); const from = tall(); PLAYED(); if (Math.abs(tall() - from) > 1) OUT.push('按「' + text + '」，說明卡從' + from + '變成' + tall()); };",
    'STALE': "window.OUT = []; const look = () => [...document.querySelectorAll('.plate.on:not(.aside)')].map(node => node.textContent).join('、'); window.EACH = text => { for (let i = 0; i < 40; i++) T1(); const old = look(); window.FORCE = true; app.scene.wake(); window.FORCE = false; T1(); T1(); if (look() !== old) OUT.push('按「' + text + '」，名牌是「' + old + '」，重畫以後才變成「' + look() + '」'); };"
}
WHO = {'BAD': 'test_truth 名牌和下面的字都沒有跟畫面相反', 'HOPS': 'test_truth 名牌不會在同一步裡收起來又跑出來', 'HINTS': 'test_truth 下面的每一句都停得夠久', 'LOST': 'test_truth 每一句話不是有規則可以對，就是列在清單裡',
       'JUMP': 'test_steady 說明卡換過高度以後，到播完都不變', 'STALE': 'test_redraw、test_terms 按了以後畫面會自己更新', 'CAUSE': 'test_causes 播完說的原因，每一種選法都要成立'}


DESK0 = 'const desk = table.stage.open, tick = desk.tick, refresh = desk.refresh; '
OPS = "let kept = desk.state.ops; Object.defineProperty(desk.state, 'ops', { get: () => kept, set: list => { kept = list; %s } });"
STEP_ = "const real = openStory; window.openStory = () => { const list = real(), step = list.find(item => item.name === '%s'); "
WRONG = [
    ('關掉一個，另一個的影片也停了', DESK0 + 'desk.tick = (dt, jump) => { const old = desk.state.clock.slice(), moved = tick(dt, jump); if (desk.now().life.includes(2)) desk.state.clock = old; return moved; };', '第3步'),
    ('再打開一次，拿到原本的編號', DESK0 + 'desk.numbers[2] = desk.numbers[0];', '第2步'),
    ('打開以後，SSD裡的播放器就不見了', DESK0 + 'desk.refresh = () => { refresh(); if (desk.now().life[0]) desk.vital[0].visible = false; };', '第1步'),
    ('不在CPU上的也照樣在播', DESK0 + "desk.tick = (dt, jump) => { const facts = desk.now(), out = facts.spot.some(spot => spot && spot !== 'home'); if (out && dt > 0) desk.state.clock = desk.state.clock.map((value, i) => value + (facts.life[i] === 1 && facts.spot[i] !== 'cpu' ? dt : 0)); return tick(dt, jump); };", '第4步'),
    ('兩張號碼牌一起放在CPU上', DESK0 + OPS % "const first = list.find(op => op.op === 'move'); if (first) for (const slot in first.to) first.to[slot] = 'cpu';", '第4步'),
    ('檔案讀好就直接回到CPU', DESK0 + OPS % "const at = list.findIndex(op => op.op === 'fetch'); if (at > 0) { const slot = list[at].slot; list[at + 1].to = { [slot]: 'cpu', 2: 'ready' }; }", '第4步'),
    ('網路斷了，播放也跟著停', DESK0 + OPS % "for (const op of list) if (op.cut) delete op.play;", '第5步'),
    ('最後認認看，點什麼都算對', "const real = openStory; window.openStory = () => { const list = real(), step = list.find(item => item.name === '認認看'), choose = step.choose; step.choose = function (id, shown) { choose.call(this, this.asks()[this.turn].is, shown); }; return list; };", '第6步'),
    ('檔案讀好了，牌子還停在等檔案，等人按才走', STEP_ % '輪流用CPU' + "const guess = step.guess; step.guess = function () { lead('檔案讀好以後呢？', () => rollTo(8, () => guess.call(this))); }; return list; };", '0+停下來的時候'),
    ('點錯播放器，說成影片的解釋', STEP_ % '認認看' + "const what = step.what; step.what = function (id) { return what.call(this, id === 'app' ? 'film' : id); }; return list; };", '第6步：點錯的時候'),
    ('點錯還在跑的行程，說成已經結束的那個編號', STEP_ % '認認看' + "const what = step.what; step.what = function (id) { const text = what.call(this, id); return id.startsWith('proc') ? text.replace(/\\d+/, table.stage.open.numbers[1 - table.stage.open.state.who]) : text; }; return list; };", '第6步：點錯的時候'),
    ('鍵盤走到的名牌又變成慢慢淡入', "document.head.append(Object.assign(document.createElement('style'), { textContent: '#pins > .plate.key:focus-visible { transition: opacity .25s !important; }' }));", '0+第6步用鍵盤'),
]


def open_wrong(browser):
    plain_page, out = ui.Page, []

    def go(breaks):
        class Broken(plain_page):
            def __init__(self, *args, **options):
                super().__init__(*args, **options)
                if breaks:
                    self.run(breaks)
        ui.Page = Broken
        ui.RESULTS.clear()
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                ui.run_all(browser, [ui.test_open, ui.test_open_keys])
        finally:
            ui.Page = plain_page
        return [row['name'] for row in ui.RESULTS if row['kind'] != 'PASS']
    before = go('')
    for name, breaks, want in WRONG:
        after = go(breaks)
        good = not before and any(row.startswith(want) for row in after)
        out.append({'類別': '0+站', '弄壞什麼': name, '怎麼弄壞': breaks, '走法': '整支test_open和test_open_keys', '應該抓到的測試': want, '沒弄壞的時候': before, '弄壞以後抓到': after, '換回來以後': [], '對不對': good})
        print(('抓到了　' if good else '沒抓到　') + name + '　' + '、'.join(row[:30] for row in after), flush=True)
    again = go('')
    for row in out:
        row['換回來以後'] = again
        row['對不對'] = row['對不對'] and not again
    return out


def found(browser, way, breaks, kind):
    page = ui.Page(browser, 1280, 720)
    page.run(ui.CLOCK + ui.TRUTH)
    page.run("openStation('stream'); PLAYED();")
    if kind in WATCHES:
        page.run(WATCHES[kind])
    if breaks:
        page.run(breaks)
    stop = page.run(CLICK, list(way))
    rows = ui.causes(ui.said(page), ui.CAUSE_NETS[way[0]], *CAUSE_OF[way[0]]) if kind == 'CAUSE' and not stop else page.run(CAUGHT, kind)
    page.close()
    if stop:
        raise RuntimeError(stop)
    general = set(ui.GENERAL.strip().split('\n'))
    if kind == 'HINTS':
        rows = ['%s　%.1f秒' % (text, run / 30) for text, run in rows if run / 30 < len(ui.re.sub('[，。？：「」]', '', text.split('｜')[1])) / 7]
    if kind == 'LOST':
        rows = [text for text in rows if text not in general]
    return rows


def report_itself():
    full = {'test_one': ['有走到的'], 'test_two': ['停掉之前走到的', '停掉之後的'], 'test_three': ['第三支']}
    keep, plan = ui.OPTIONS.copy(), ui.PLAN

    def go(miss=False, stop=False, skip=False):
        def test_one(browser):
            ui.check('有走到的', True)

        def test_two(browser):
            ui.check('停掉之前走到的', True)
            if stop:
                raise ValueError('故意停掉')
            ui.check('停掉之後的', True)

        def test_three(browser):
            ui.check('第三支', True)
        ui.PLAN = pathlib.Path('/tmp/break-plan.json')
        ui.PLAN.write_text(json.dumps(dict(full, test_one=['有走到的', '漏掉的那一項']) if miss else full, ensure_ascii=False), encoding='utf-8')
        ui.OPTIONS.update(only='test_one,test_two' if skip else None, plan=False, report=None)
        ui.RESULTS.clear()
        tests, fake = [test_one, test_two, test_three], type('Browser', (), {'contexts': []})()
        with contextlib.redirect_stdout(io.StringIO()):
            ui.run_all(fake, tests)
            code = ui.finish(tests)
        rows = ['%s %s' % (row['kind'], row['name']) for row in ui.RESULTS if row['kind'] != 'PASS']
        ui.PLAN.unlink()
        return rows + (['結束代碼%d' % code] if code else [])
    out = []
    for name, how, args, want in (
        ('少跑一項，報告要說得出是哪一項沒走到', '清單裡多一項，測試沒有走到它', {'miss': True}, ['NOTRUN 漏掉的那一項', '結束代碼1']),
        ('測試中途停掉，停掉的地方和後面沒走到的都要列出來', '第二支測試跑到一半丟出錯誤', {'stop': True}, ['ERROR test_two中途停掉', 'NOTRUN 停掉之後的']),
        ('這次沒有選的，要列成這次不跑，不能不見', '只選前兩支來跑', {'skip': True}, ['SKIP 第三支'])):
        before, after, again = go(), go(**args), go()
        out.append({'類別': '測試報告', '弄壞什麼': name, '怎麼弄壞': how, '走法': '三支假的測試', '應該抓到的測試': '測試報告自己', '沒弄壞的時候': before, '弄壞以後抓到': after, '換回來以後': again, '對不對': not before and not again and all(item in after for item in want)})
    ui.OPTIONS.clear()
    ui.OPTIONS.update(keep)
    ui.PLAN = plan
    return out


if __name__ == '__main__':
    rows, good = [], True
    with sync_playwright() as player:
        browser = player.chromium.launch(executable_path=ui.CHROME, args=ui.SOFT)
        for name, way, breaks, kind, word in CASES:
            before = found(browser, way, '', kind)
            after = found(browser, way, breaks, kind)
            again = found(browser, way, '', kind)
            caught = [text for text in after if word in text]
            fine = not before and bool(caught) and not again
            good &= fine
            rows.append({'類別': '作品', '弄壞什麼': name, '怎麼弄壞': breaks, '走法': '，'.join([way[0], *way[1]]), '應該抓到的測試': WHO[kind], '沒弄壞的時候': before, '弄壞以後抓到': after, '換回來以後': again, '對不對': fine})
            print(('抓到了　' if fine else '沒抓到　') + name + '　' + (caught[0] if caught else str(after[:2])) + '　換回來' + ('是好的' if not again else '還是有問題：' + str(again[:2])) + ('' if not before else '　沒弄壞就有問題：' + str(before[:2])), flush=True)
        print('\n0+站')
        for row in open_wrong(browser):
            good &= row['對不對']
            rows.append(row)
        browser.close()
    print('\n下面看的是測試報告自己會不會漏，跟作品沒有關係')
    for row in report_itself():
        good &= row['對不對']
        rows.append(row)
        print(('抓到了　' if row['對不對'] else '沒抓到　') + row['弄壞什麼'] + '　' + '、'.join(row['弄壞以後抓到']))
    for kind in ('作品', '0+站', '測試報告'):
        some = [row['對不對'] for row in rows if row['類別'] == kind]
        print('%s：弄壞%d種，抓到%d種' % (kind, len(some), sum(some)))
    if REPORT:
        pathlib.Path(REPORT).write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding='utf-8')
    sys.exit(0 if good else 1)
