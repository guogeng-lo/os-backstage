/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const shapes = [];
function build(THREE, RoundedBoxGeometry) {
  const lay = (geometry, x, z = 0) => shapes.push(geometry.translate(x, .3, z));
  const rod = (radius, length) => new THREE.CylinderGeometry(radius, radius, length, 28).rotateZ(Math.PI / 2);
  lay(new THREE.TorusGeometry(.92, .27, 18, 48).rotateX(Math.PI / 2), -1.5);
  lay(rod(.25, 3.5), 1.05);
  lay(rod(.36, .22), -.32);
  lay(rod(.36, .22), .08);
  lay(new THREE.SphereGeometry(.25, 24, 12), 2.8);
  lay(new RoundedBoxGeometry(.42, .34, .95, 2, .06), 2.42, .62);
  lay(new RoundedBoxGeometry(.42, .34, .68, 2, .06), 1.68, .5);
}

export function makeKey(THREE, tools, color) {
  if (!shapes.length) build(THREE, tools.RoundedBoxGeometry);
  const metal = tools.solid({ color: color, metalness: .82, roughness: .3, envMapIntensity: 1.15 });
  const key = new THREE.Group();
  for (const shape of shapes) key.add(tools.shaded(new THREE.Mesh(shape, metal)));
  return key;
}
