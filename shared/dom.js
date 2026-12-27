/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];

function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const key in attrs || {}) {
    if (key === 'class') node.className = attrs[key];
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), attrs[key]);
    else if (attrs[key] === true) node.setAttribute(key, '');
    else if (attrs[key] !== false && attrs[key] !== null) node.setAttribute(key, attrs[key]);
  }
  node.append(...children.flat().filter(child => child !== null && child !== undefined));
  return node;
}

function svg(tag, attrs, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const key in attrs || {}) node.setAttribute(key, attrs[key]);
  node.append(...children);
  return node;
}

function icon(name) {
  return svg('svg', { viewBox: '0 0 24 24', class: 'icon' + (['play', 'pause', 'next', 'back'].includes(name) ? ' solid' : ''), 'aria-hidden': 'true' }, svg('path', { d: ICONS[name] }));
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const trim = value => String(Math.round(value * 100) / 100);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const JOB_LOOKS = [
  { name: '影片', kind: 'film', color: '#282d35' },
  { name: '圖片', kind: 'image', color: '#2c69a6' },
  { name: '解壓縮', kind: 'zip', color: '#d4d9de', pale: true },
  { name: '音樂', kind: 'music', color: '#1f8a63' },
  { name: '備份', kind: 'copy', color: '#7f55b4' },
  { name: '掃毒', kind: 'scan', color: '#8d6b0c' },
  { name: '翻譯', kind: 'words', color: '#5fb3bd', pale: true },
  { name: '列印', kind: 'print', color: '#93315f' }
];
const lookOf = id => JOB_LOOKS[(Number(id.slice(1)) - 1) % JOB_LOOKS.length];
const jobIcon = kind => svg('svg', { viewBox: '0 0 24 24', class: 'mark ' + kind, 'aria-hidden': 'true' }, svg('path', { d: JOB_ICONS[kind] }));

console.log('%cOS：幕後', 'font: 600 18px sans-serif', '\n想看程式怎麼寫的話，原始碼在 https://github.com/guogeng-lo/os-backstage\n想拿去用，先看一下LICENSE.txt。© 2026 guogeng-lo');
