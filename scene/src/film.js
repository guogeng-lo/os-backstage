/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const PAN = .08;

const SKY = [
  ['#7a6fa8', '#f7b7a0', '#ffe3bd'], ['#7fb4dd', '#cfe6ee', '#fff0c9'], ['#2f8fd6', '#8fcdf0', '#dff3fb'], ['#46b0d8', '#aee3e6', '#f4f7dc'], ['#1f6fae', '#6fb6da', '#cfe9f2'],
  ['#2b3440', '#4b5966', '#76858f'], ['#86b7cf', '#d3e6e4', '#f7efdc'], ['#6d3a6e', '#e2614a', '#ffc266'], ['#0b1534', '#1d2f63', '#3f558e'], ['#120f2e', '#2a2050', '#533a70'], ['#081c2c', '#0e3a4a', '#1f6b66'], ['#2f3f63', '#c98a8d', '#f8d9b4']
];
const SEA = ['#5a6f9c', '#4d93b5', '#1f74b4', '#1c93a6', '#0f4f86', '#222c37', '#5b98a6', '#7a3f55', '#14234c', '#171437', '#0c2b39', '#5c5f82'];

function drawBoat(x, dark = false) {
  x.fillStyle = 'rgba(0,0,0,.18)'; x.beginPath(); x.ellipse(0, 34, 96, 9, 0, 0, 7); x.fill();
  x.strokeStyle = '#5c4330'; x.lineWidth = 7; x.beginPath(); x.moveTo(0, 6); x.lineTo(0, -152); x.stroke();
  x.fillStyle = dark ? '#d9dfe8' : '#ffffff'; x.beginPath(); x.moveTo(9, -146); x.quadraticCurveTo(86, -76, 78, -14); x.lineTo(9, -14); x.closePath(); x.fill();
  x.fillStyle = '#c8473d'; x.beginPath(); x.moveTo(-8, -128); x.quadraticCurveTo(-56, -64, -60, -14); x.lineTo(-8, -14); x.closePath(); x.fill();
  x.fillStyle = dark ? '#4a3527' : '#7b5339'; x.beginPath(); x.moveTo(-88, -4); x.lineTo(92, -4); x.quadraticCurveTo(74, 34, 40, 34); x.lineTo(-46, 34); x.quadraticCurveTo(-76, 30, -88, -4); x.fill();
  x.fillStyle = '#f1ece2'; x.fillRect(-86, -6, 176, 8);
}

function drawFrame(x, w, h, n, bare = false) {
  const i = (n - 1) % SKY.length, k = h / 600, sea = h * .62;
  const [top, mid, low] = SKY[i];
  const at = (px, py) => [w * px, h * py];
  const shape = (color, points) => { x.fillStyle = color; x.beginPath(); points.forEach(([px, py], j) => (j ? x.lineTo(...at(px, py)) : x.moveTo(...at(px, py)))); x.closePath(); x.fill(); };
  const disc = (color, px, py, r) => { x.fillStyle = color; x.beginPath(); x.arc(w * px, h * py, r * k, 0, 7); x.fill(); };
  const cloud = (px, py, s, color) => { for (const [dx, dy, r] of [[-46, 6, 26], [-16, -12, 36], [22, -4, 32], [52, 8, 22]]) disc(color, px + dx * s * k / w, py + dy * s * k / h, r * s); };
  x.save();
  x.beginPath(); x.rect(0, 0, w, h); x.clip();
  const sky = x.createLinearGradient(0, 0, 0, sea);
  sky.addColorStop(0, top); sky.addColorStop(.65, mid); sky.addColorStop(1, low);
  x.fillStyle = sky; x.fillRect(0, 0, w, sea + 1);
  const light = [[.64, .6, 84, '#fff1cf'], [.3, .3, 52, '#fffbe6'], [.76, .17, 46, '#ffffff'], [.2, .2, 48, '#fffdf0'], null, null, [.2, .3, 40, '#fff9e2'], [.78, .55, 98, '#ffe9a8'], [.72, .22, 46, '#f3f6ff'], null, [.3, .2, 34, '#e9fff8'], [.66, .58, 70, '#ffeac4']][i];
  if (light) disc(light[3], light[0], light[1], light[2]);
  if (i === 2) { cloud(.3, .2, 1.25, '#ffffff'); cloud(.56, .34, .8, 'rgba(255,255,255,.85)'); }
  if (i === 3) cloud(.62, .16, .8, 'rgba(255,255,255,.9)');
  if (i === 5) { cloud(.2, .12, 2.3, '#232b35'); cloud(.55, .08, 2.6, '#1d242d'); cloud(.86, .14, 2.1, '#262f39'); shape('#ffe98a', [[.68, .2], [.6, .42], [.655, .42], [.62, .6], [.74, .36], [.68, .36], [.72, .2]]); }
  if (i === 6) ['#d9534a', '#ee9a3d', '#f4d758', '#5fb36b', '#3f86c8', '#7a5fae'].forEach((color, j) => { x.strokeStyle = color; x.globalAlpha = .82; x.lineWidth = 17 * k; x.beginPath(); x.arc(w * .56, sea + 30 * k, (330 - j * 17) * k, Math.PI, 0); x.stroke(); x.globalAlpha = 1; });
  if (i === 8 || i === 9 || i === 10) for (let s = 0; s < 34; s++) disc('rgba(255,255,255,' + (.45 + (s % 5) * .11) + ')', (s * .173 + .05) % 1, (s * .097 + .03) % .5, 1.6 + (s % 3));
  if (i === 8) disc('#1a2b5c', .742, .205, 40);
  if (i === 9) for (const [px, py, r, color] of [[.3, .24, 120, '#ff8f7a'], [.62, .17, 96, '#ffd66e'], [.8, .34, 74, '#7fd0ff']]) for (let s = 0; s < 14; s++) { const a = s / 14 * Math.PI * 2, c = Math.cos(a), d = Math.sin(a); x.strokeStyle = color; x.lineWidth = 6 * k; x.lineCap = 'round'; x.beginPath(); x.moveTo(w * px + c * r * .38 * k, h * py + d * r * .38 * k); x.lineTo(w * px + c * r * k, h * py + d * r * k); x.stroke(); }
  if (i === 10) for (const [y, color] of [[.2, 'rgba(110,240,190,.35)'], [.3, 'rgba(90,200,220,.3)']]) { x.strokeStyle = color; x.lineWidth = 60 * k; x.beginPath(); x.moveTo(-20, h * y); x.bezierCurveTo(w * .3, h * (y - .16), w * .6, h * (y + .2), w + 20, h * (y - .06)); x.stroke(); }
  if (i === 0) shape('#6b5f8c', [[0, .62], [0, .5], [.1, .46], [.2, .52], [.34, .56], [.44, .62]]);
  if (i === 7) shape('#4d2a4b', [[0, .62], [.08, .54], [.2, .5], [.32, .57], [.42, .62]]);
  x.fillStyle = SEA[i]; x.fillRect(0, sea, w, h - sea);
  if (light && i !== 2) { x.fillStyle = light[3]; for (let s = 0; s < 6; s++) { x.globalAlpha = .55 - s * .07; const wide = light[2] * (1.5 - s * .12) * k; x.fillRect(w * light[0] - wide / 2 + (s % 2 ? 12 : -8) * k, sea + (12 + s * 24) * k, wide, 7 * k); } x.globalAlpha = 1; }
  x.fillStyle = 'rgba(255,255,255,.16)';
  for (let s = 0; s < 15; s++) x.fillRect(w * ((s * .23 + .04) % 1), sea + (18 + s * 14) * k, (70 + (s % 4) * 34) * k, 4 * k);
  if (i === 1) {
    shape('#5a6b57', [[.68, .66], [.72, .56], [.86, .52], [1, .56], [1, .68]]);
    shape('#f6f2ea', [[.82, .55], [.835, .2], [.885, .2], [.9, .55]]);
    shape('#c8473d', [[.831, .3], [.828, .39], [.892, .39], [.889, .3]]);
    shape('#3c4650', [[.825, .2], [.86, .12], [.895, .2]]);
    shape('#fff2b8', [[.84, .165], [.88, .165], [.88, .2], [.84, .2]]);
  }
  if (i === 3) {
    shape('#e8d39a', [[.56, .7], [.64, .6], [.8, .56], [.96, .62], [1, .7], [1, .74], [.6, .74]]);
    shape('#3f8f55', [[.63, .61], [.7, .53], [.82, .51], [.93, .59], [.96, .63], [.66, .64]]);
    for (const [px, tall] of [[.72, .3], [.84, .24]]) { x.strokeStyle = '#7b5a3a'; x.lineWidth = 13 * k; x.lineCap = 'round'; x.beginPath(); x.moveTo(w * px, h * .56); x.quadraticCurveTo(w * (px + .01), h * (tall + .12), w * (px + .03), h * tall); x.stroke(); x.strokeStyle = '#2c7a45'; x.lineWidth = 12 * k; for (const [dx, dy] of [[-.075, .03], [-.05, -.05], [.02, -.07], [.075, -.02], [.07, .06]]) { x.beginPath(); x.moveTo(w * (px + .03), h * tall); x.quadraticCurveTo(w * (px + .03 + dx * .6), h * (tall + dy - .035), w * (px + .03 + dx), h * (tall + dy + .02)); x.stroke(); } }
  }
  if (i === 4) {
    x.fillStyle = '#17324a'; x.beginPath(); x.moveTo(w * .7, h * .68); x.quadraticCurveTo(w * .7, h * .48, w * .725, h * .4); x.quadraticCurveTo(w * .64, h * .42, w * .59, h * .29); x.quadraticCurveTo(w * .69, h * .26, w * .745, h * .35); x.quadraticCurveTo(w * .8, h * .26, w * .9, h * .29); x.quadraticCurveTo(w * .85, h * .42, w * .765, h * .4); x.quadraticCurveTo(w * .79, h * .5, w * .8, h * .68); x.fill();
    for (const [px, py, r] of [[.67, .66, 26], [.72, .69, 30], [.79, .69, 30], [.84, .66, 24], [.62, .63, 12], [.88, .62, 13]]) disc('rgba(255,255,255,.9)', px, py, r);
  }
  if (i === 5) { x.strokeStyle = 'rgba(210,225,235,.5)'; x.lineWidth = 4 * k; for (let s = 0; s < 46; s++) { const px = w * ((s * .137) % 1.05), py = h * ((s * .211) % .95); x.beginPath(); x.moveTo(px, py); x.lineTo(px - 13 * k, py + 40 * k); x.stroke(); } }
  if (i === 9) { for (const [px, wide, tall] of [[.02, .08, .16], [.1, .06, .23], [.17, .09, .13], [.86, .06, .2], [.92, .1, .15]]) { shape('#0c0a20', [[px, .63], [px, .62 - tall], [px + wide, .62 - tall], [px + wide, .63]]); for (let s = 0; s < 4; s++) shape('#ffd98a', [[px + .012 + (s % 2) * .026, .64 - tall + Math.floor(s / 2) * .05], [px + .024 + (s % 2) * .026, .64 - tall + Math.floor(s / 2) * .05], [px + .024 + (s % 2) * .026, .665 - tall + Math.floor(s / 2) * .05], [px + .012 + (s % 2) * .026, .665 - tall + Math.floor(s / 2) * .05]]); } }
  if (bare) { x.restore(); return; }
  const bx = w * (.3 + (i % 10) * .032), by = sea + 62 * k, tilt = i === 5 ? -.2 : (i % 2 ? .035 : -.035), dark = i === 5 || i >= 8;
  x.translate(bx, by); x.rotate(tilt); x.scale(k * 1.28, k * 1.28);
  drawBoat(x, dark);
  x.restore();
}

function createPlayer(THREE, down) {
  const u = { uPan: { value: 0 }, uVeil: { value: 0 }, uSpin: { value: -1 }, uDone: { value: 0 }, uLoad: { value: 0 }, uIcon: { value: 0 }, uTotal: { value: 10 }, uDim: { value: 1 } };
  const material = new THREE.MeshBasicMaterial({ toneMapped: false });
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `
uniform float uPan, uVeil, uSpin, uDone, uLoad, uIcon, uTotal, uDim;
float cover(float d, float px) { return clamp(0.5 - d / px, 0.0, 1.0); }
float bar(vec2 p, vec2 a, vec2 s, float r) { vec2 h = s * 0.5, q = abs(p - a - h) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float play(vec2 p, float r) { return max(-p.x - r * 0.62, max(p.x * 0.5 + p.y * 0.866, p.x * 0.5 - p.y * 0.866) - r * 0.55); }
void main() {`).replace('#include <map_fragment>', `
  { vec2 q = vec2(vMapUv.x, ${down ? 'vMapUv.y' : '1.0 - vMapUv.y'}), p = q * vec2(1600.0, 1000.0);
    float px = max(length(vec2(dFdx(p.x), dFdy(p.x))), 0.5);
    vec3 c = texture2D(map, vec2(q.x * ${(1 - PAN).toFixed(2)} + uPan * ${PAN.toFixed(2)}, vMapUv.y)).rgb;
    c *= 1.0 - 0.72 * uVeil;
    c *= mix(1.0, 0.35, smoothstep(800.0, 1000.0, p.y));
    vec2 m = p - vec2(800.0, 470.0);
    if (uSpin >= 0.0) {
      float ring = cover(abs(length(m) - 118.0) - 17.0, px);
      float a = mod(atan(m.y, m.x) - uSpin, 6.2832), lead = 118.0 * min(a - 2.0, 6.2832 - a);
      float arc = a < 2.0 ? 1.0 : 0.0;
      vec2 e1 = 118.0 * vec2(cos(uSpin), sin(uSpin)), e2 = 118.0 * vec2(cos(uSpin + 2.0), sin(uSpin + 2.0));
      float tip = max(cover(length(m - e1) - 17.0, px), cover(length(m - e2) - 17.0, px));
      c = mix(c, vec3(1.0), ring * 0.18);
      c = mix(c, vec3(1.0), max(ring * arc, tip));
    }
    if (uIcon < 0.5) c = mix(c, vec3(1.0), cover(play(m, 118.0), px));
    vec2 b = p - vec2(92.0, 902.0);
    if (uIcon < 0.5) c = mix(c, vec3(1.0), cover(play(b, 34.0), px));
    else c = mix(c, vec3(1.0), max(cover(bar(b, vec2(-25.0, -28.0), vec2(17.0, 56.0), 4.0), px), cover(bar(b, vec2(8.0, -28.0), vec2(17.0, 56.0), 4.0), px)));
    float x0 = 170.0, w = 1360.0, d = bar(p, vec2(x0, 890.0), vec2(w, 24.0), 12.0), on = cover(d, px), f = (p.x - x0) / w;
    c = mix(c, vec3(1.0), on * 0.16);
    c = mix(c, vec3(1.0), on * 0.38 * step(f, uLoad));
    c = mix(c, vec3(1.0, 0.195, 0.0103), on * step(f, uDone));
    float cell = abs(fract(f * uTotal + 0.5) - 0.5) / uTotal * w;
    if (f > 0.5 / uTotal && f < 1.0 - 0.5 / uTotal) c = mix(c, vec3(0.0), on * 0.55 * clamp((3.0 - cell) / px + 0.5, 0.0, 1.0));
    diffuseColor.rgb = c * uDim; }`);
  };
  material.customProgramCacheKey = () => 'player' + (down ? 'd' : 'u');
  return { material: material, set(values) { for (const key in values) u['u' + key].value = values[key]; }, get dim() { return u.uDim; }, get look() { return { Done: u.uDone.value, Pan: u.uPan.value, Spin: u.uSpin.value }; } };
}

export { PAN, drawFrame, drawBoat, createPlayer };
