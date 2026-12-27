/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const esbuild = require('esbuild');

const OUT = path.join(__dirname, 'dist');
const PAGES = ['index.html', 'task1/index.html', 'task2/index.html', 'task2/deadlock.html', 'task3/index.html', 'task4/index.html'];
const COPY = ['LICENSE.txt', 'THIRD_PARTY_NOTICES.md', '.nojekyll', 'shared/fonts', 'scene/scene.bundle.js', 'scene/assets', 'task1/cpu.webp', 'about'];
const NOTE = '/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt | 圖示Lucide（ISC、MIT）、音效Kenney（CC0）等外部素材見THIRD_PARTY_NOTICES.md */';
const TEST = process.argv.includes('--test');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');

function write(file, text) {
  fs.mkdirSync(path.dirname(path.join(OUT, file)), { recursive: true });
  fs.writeFileSync(path.join(OUT, file), text);
}
const minify = (text, loader, more) => esbuild.transformSync(text, Object.assign({ loader: loader, minify: true, charset: 'utf8', legalComments: 'none', target: 'es2020' }, more)).code.trim();
const stamp = text => crypto.createHash('sha256').update(text).digest('hex').slice(0, 8);

function openForTest(text) {
  const names = [...new Set([...text.matchAll(/^(?:async )?(?:const|let|function|class) ([A-Za-z_$][\w$]*)/gm)].map(match => match[1]))];
  return text + '\n' + names.map(name => 'Object.defineProperty(window, ' + JSON.stringify(name) + ', { configurable: true, get: () => ' + name + ', set: value => { ' + name + ' = value; } });').join('\n');
}

function build() {
  fs.rmSync(OUT, { recursive: true, force: true });
  for (const file of COPY) fs.cpSync(path.join(__dirname, file), path.join(OUT, file), { recursive: true });
  let style = null;
  for (const page of PAGES) {
    const folder = path.dirname(page);
    const inside = file => path.posix.join(folder, file);
    let html = read(page).replace(/<!--[\s\S]*?-->\n?/g, '');
    const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">\n?/g)];
    const css = minify(sheets.map(match => read(inside(match[1]))).join('\n'), 'css');
    if (style === null) { style = css; write('shared/style.css', NOTE + '\n' + css + '\n'); }
    if (css !== style) throw new Error(page + '用的樣式和首頁不一樣');
    const base = folder === '.' ? '' : '../';
    html = html.replace(sheets[0][0], '<link rel="stylesheet" href="' + base + 'shared/style.css?v=' + stamp(css) + '">\n');
    for (const match of sheets.slice(1)) html = html.replace(match[0], '');
    const scripts = [...html.matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>\n?/g)];
    const source = scripts.map(match => (match[1] ? read(inside(match[1])).replace(/\nif \(typeof module !== 'undefined'\)[\s\S]*$/, '\n') : match[2])).join('\n');
    const code = minify(TEST ? openForTest(source) : source, 'js', { format: 'iife' });
    const name = page === 'index.html' ? 'main.js' : path.basename(page) === 'index.html' ? 'lab.js' : 'deadlock.js';
    write(inside(name), NOTE + '\n' + code + '\n');
    scripts.forEach((match, i) => { html = html.replace(match[0], () => (i ? '' : '<script src="' + name + '?v=' + stamp(code) + '"></script>\n')); });
    write(page, html);
  }
}

function check() {
  const files = fs.readdirSync(OUT, { recursive: true, withFileTypes: true }).filter(item => item.isFile()).map(item => path.relative(OUT, path.join(item.parentPath, item.name)));
  const bad = files.filter(file => /\.map$|^(tests|docs|scene\/src|\.git)/.test(file));
  for (const file of files.filter(name => /\.(js|css|html)$/.test(name) && !name.startsWith('scene/assets'))) {
    const text = fs.readFileSync(path.join(OUT, file), 'utf8');
    if (text.includes('sourceMappingURL')) bad.push(file + '有Source Map');
    if (!TEST && /\b(openLab|goHome|toStep|simulateSchedule|makeJobs)\b/.test(text)) bad.push(file + '還看得到原本的函式名稱');
  }
  if (bad.length) throw new Error('不能放上網：' + bad.join('、'));
  const size = files.reduce((sum, file) => sum + fs.statSync(path.join(OUT, file)).size, 0);
  console.log('dist/ ' + files.length + '個檔案，' + (size / 1e6).toFixed(1) + 'MB');
}

function single(target) {
  const take = file => fs.readFileSync(path.join(OUT, file));
  const safe = text => text.replace(/<\/script/g, '<\\/script');
  const css = take('shared/style.css').toString().replace(/url\("?(fonts\/[^")]+)"?\)/g, (all, file) => 'url(data:font/woff2;base64,' + take('shared/' + file).toString('base64') + ')');
  const parts = fs.readdirSync(path.join(OUT, 'scene/assets')).sort().map(name => '<script>' + take('scene/assets/' + name) + '</script>').join('\n');
  const chip = 'data:image/webp;base64,' + take('task1/cpu.webp').toString('base64');
  const paper = (id, file) => '<template id="' + id + '">' + take(file).toString().replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</template>\n';
  let html = take('index.html').toString();
  html = html.replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + css + '</style>');
  html = html.replace(/<script src="main\.js[^>]+><\/script>/, () => '<script>window.OS3D = [];</script>\n' + parts + '\n<script>' + safe(take('scene/scene.bundle.js').toString()) + '</script>\n<script>' + safe(take('main.js').toString()).replace(/task1\/cpu\.webp/g, chip) + '</script>');
  html = html.replace(/src="(about\/[^"]+)"/g, (all, file) => 'src="data:image/webp;base64,' + take(file).toString('base64') + '"');
  html = html.replace(/<link rel="license"[^>]+>\n/, '');
  html = html.replace('</body>', () => paper('license', 'LICENSE.txt') + paper('notices', 'THIRD_PARTY_NOTICES.md') + '</body>');
  fs.writeFileSync(target, html);
  console.log(target + ' ' + (html.length / 1e6).toFixed(1) + 'MB');
}

build();
check();
const at = process.argv.indexOf('--single');
if (at > 0) single(process.argv[at + 1]);
