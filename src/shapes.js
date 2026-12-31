import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
const materials = new Map()
const shapes = new Map()
export const v = (x, y, z) => new T.Vector3(x, y, z)
export function material(c) {
  if (c.isMaterial) return c
  if (!materials.has(c))
    materials.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.43, metalness: 0.015 }))
  return materials.get(c)
}
function geom(key, create) {
  if (!shapes.has(key)) shapes.set(key, create())
  return shapes.get(key)
}
export function add(parent, o, x = 0, y = 0, z = 0) {
  parent.add(o)
  o.position.set(x, y, z)
  return o
}
export const group = (p, ...pos) => add(p, new T.Group(), ...pos)
export function mesh(p, g, c, ...pos) {
  const m = add(p, new T.Mesh(g, material(c)), ...pos)
  m.castShadow = m.receiveShadow = true
  return m
}
export function box(p, c, x, y, z, w, h, d, r = 0.06) {
  r = Math.min(r, w / 2, h / 2, d / 2)
  return mesh(
    p,
    geom([w, h, d, r].join(), () =>
      r ? new RoundedBoxGeometry(w, h, d, 3, r) : new T.BoxGeometry(w, h, d),
    ),
    c,
    x,
    y,
    z,
  )
}
export function ball(p, c, x, y, z, w, h = w, d = w) {
  const m = mesh(
    p,
    geom('sphere', () => new T.SphereGeometry(1, 32, 22)),
    c,
    x,
    y,
    z,
  )
  m.scale.set(w, h, d)
  return m
}
export function cyl(p, c, x, y, z, r, h, b = r) {
  return mesh(
    p,
    geom('c' + [r, h, b].join(), () => new T.CylinderGeometry(r, b, h, 40)),
    c,
    x,
    y,
    z,
  )
}
export function rod(p, c, a, b, r, r1 = r) {
  const start = v(...a),
    end = v(...b),
    mid = start.clone().lerp(end, 0.5)
  const obj = cyl(p, c, ...mid.toArray(), r1, start.distanceTo(end), r)
  obj.quaternion.setFromUnitVectors(v(0, 1, 0), end.sub(start).normalize())
  return obj
}
export function pipe(p, c, points, r = 0.05) {
  const path = new T.CatmullRomCurve3(points.map((pt) => v(...pt)))
  return mesh(p, new T.TubeGeometry(path, Math.max(points.length * 5, 26), r, 10, false), c)
}
export function ring(p, c, x, y, z, r, t = 0.04, arc = Math.PI * 2) {
  return mesh(
    p,
    geom('r' + [r, t, arc].join(), () => new T.TorusGeometry(r, t, 12, 56, arc)),
    c,
    x,
    y,
    z,
  )
}
export function lighting(scene) {
  const sky = new T.HemisphereLight(0xfffaff, 0xdceaff, 1.92)
  const sun = add(scene, new T.DirectionalLight(0xfff2de, 1.62), -6, 11, 6)
  add(scene, new T.DirectionalLight(0xeafaff, 0.75), 5, 4, -3)
  scene.add(sky)
  return sun
}
