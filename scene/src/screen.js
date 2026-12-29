/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
import * as THREE from 'three';


export function createScreen(base, glyphs, aniso) {
  for (const t of [base, glyphs]) { t.anisotropy = aniso; t.needsUpdate = true; }
  const u = { uP: { value: new THREE.Vector3() }, uS: { value: new THREE.Vector3(0, 1, 1) }, uG: { value: glyphs }, uDim: { value: 1 } };
  const m = new THREE.MeshBasicMaterial({ map: base, toneMapped: false });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `
uniform vec3 uP, uS; uniform sampler2D uG; uniform float uDim;
const vec2 AT = vec2(840.0, 180.0);
float rbox(vec2 p, vec2 a, vec2 s, float r) { vec2 h = s * 0.5, q = abs(p - a - h) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float ink(vec2 at, vec2 gx, vec2 gy) { return textureGrad(uG, at / AT, gx / AT, gy / AT).r; }
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
void job(inout vec3 c, vec2 p, vec2 dx, vec2 dy, float v, float st, vec2 bar, vec2 size, float top, float k, vec2 word) {
  float px = max(length(vec2(dx.x, dy.x)), 0.5), w = max(size.x * v, 0.001);
  float inside = clamp(0.5 - rbox(p, bar, size, 22.0) / px, 0.0, 1.0), fill = v <= 0.0 ? 0.0 : clamp(0.5 - rbox(p, bar, vec2(w, size.y), min(22.0, w * 0.5)) / px, 0.0, 1.0);
  c = mix(c, lin(vec3(0.933, 0.424, 0.047)), min(inside, fill));
  vec2 q = vec2(1666.0 - p.x, p.y - top) / k; float n = floor(v * 100.0 + 0.0001), a = 0.0;
  if (q.x > 0.0 && q.y > 0.0 && q.y < 100.0) {
    if (q.x < 76.0) a = ink(vec2(630.0 - q.x, q.y), dx / k, dy / k);
    else { float i = floor((q.x - 76.0) / 47.0), d = mod(floor(n / pow(10.0, i) + 0.0001), 10.0); if (i < (n >= 100.0 ? 3.0 : n >= 10.0 ? 2.0 : 1.0)) a = ink(vec2(4.0 + d * 55.0 + 47.0 - (q.x - 76.0 - i * 47.0), q.y), dx / k, dy / k); }
  }
  c = mix(c, lin(vec3(0.125, 0.145, 0.169)), a);
  vec2 t = p - word; if (t.x > 0.0 && t.x < 170.0 && t.y > 0.0 && t.y < 70.0) c = mix(c, lin(vec3(0.322, 0.345, 0.380)), ink(vec2(4.0 + st * 200.0 + t.x, 105.0 + t.y), dx, dy));
}
void main() {`).replace('#include <map_fragment>', `#include <map_fragment>
  { vec2 p = vMapUv * vec2(1920.0, 1200.0), dx = dFdx(p), dy = dFdy(p); vec3 c = diffuseColor.rgb;
    job(c, p, dx, dy, uP.x, uS.x, vec2(625.0, 250.0), vec2(770.0, 58.0), 232.0, 1.0, vec2(622.0, 337.0));
    job(c, p, dx, dy, uP.y, uS.y, vec2(485.0, 638.0), vec2(930.0, 44.0), 623.8, 0.872, vec2(482.0, 700.0));
    job(c, p, dx, dy, uP.z, uS.z, vec2(485.0, 966.0), vec2(930.0, 44.0), 951.8, 0.872, vec2(482.0, 1028.0));
    diffuseColor.rgb = c * uDim; }`);
  };
  return { material: m, set(p, s) { u.uP.value.fromArray(p); u.uS.value.fromArray(s); }, dim(v) { u.uDim.value = v; }, read: () => [u.uP.value.toArray(), u.uS.value.toArray()] };
}
